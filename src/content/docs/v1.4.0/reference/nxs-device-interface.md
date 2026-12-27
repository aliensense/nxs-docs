---
title: NXS Device Interface
sidebar:
  order: 8
slug: v1.4.0/reference/nxs-device-interface
---

Applies to: NXS v1.4 · release 1.4.0, `RELEASE` bytes `01 04 00 00` · image format 1.4

| Document set | |
|---|---|
| [Device Reference](../nxs-device-reference/) | interfaces, performance and limits, shipped personalities, versioning |
| [Interface Description](../nxs-host-interface/) | transports, register map, commands, procedures |
| [Integration & Operation Manual](../nxs-integration-manual/) | design-in, host setup, workflows |
| [Click Personality Reference](../nxs-click-personalities/) | authoring personalities for unsupported sensors |
| [Cam Personality Reference](../nxs-cam-personalities/) | describing camera chains for the camera ports |
| [MCP Tool Reference](../nxs-mcp/) | operating and configuring through an AI agent |
| **NXS Device Interface** (this document) | what a device serves at its doors, and how a host drives it |
| [FAQ](https://aliensense.github.io/nxs-docs/hardware/faq/) | frequently asked questions |
| [Glossary](../nxs-glossary/) | one word for each thing |
| [Technical Specifications](../nxs-specifications/) | capability summary tables |

This document is the contract between an NXS device and its host. It states every rule a device must satisfy, on its own. An NXS Pod, an NXS Camera and an NXS Module serve it. So does any device a maker builds. That is a camera head on an FPGA, a sensor on a microcontroller, or a compound device with a camera, an IMU and a drive. The device programs its own hardware and serves this interface, nothing else.

No header cell, region type, kind, row flag or generic rule of this document names a payload family. A family's facts live in its records, its rows and its personality.

Conventions: a number with `0x` is hexadecimal, any other decimal. Multi-byte cells are little-endian unless a cell says otherwise. RO is read-only, RW read and write, WO a cell that reads 0. "The host" is a host kernel driver, the `nxs` tool or the `nxsd` daemon. Row i is the i-th parameter row of a door, counted from 0 across every personality the door serves.

***

## 1. Scope

The interface is one register map, 64 KB behind a two-byte I²C register pointer, that a device serves at one or more doors. A door is one 7-bit I²C address. A device chooses how many doors it exposes:

| Device | Doors | Why |
|---|---|---|
| NXS Pod | the NXS Pod door at the link's NXS Pod alias and the camera door at the camera alias | the host's camera driver owns the camera door, a driver door, and the port's owner the NXS Pod door |
| NXS Camera | one door, `0x31` on a connector or the link's camera alias behind an NXS Hub | a head with no NXS Pod |
| NXS Module | one door | a compute module an NXS Hub feeds |
| a maker's device | one door, or two where a host kernel driver must own one | the maker's choice |

A door serves personalities. A personality is the one shape of every sensor, actuator and camera. It configures its hardware once, runs a loop that produces samples, handles an interrupt, and exposes parameters a host adjusts live. A camera personality uses the configure and its actions, with its modes and its ranges. A Click personality uses all three.

A compound device serves one personality per part through one door. A door serves one camera personality at most, on an NXS Module too. How a device implements a personality is its own: a program on a microcontroller's VM, a state machine in RTL, a loop in firmware.

Every door serves three things: a header the host hard-codes, a description the host reads once, and the live cells the host drives. Everything else a device may serve is a region the header's table names.

| Item | Requirement |
|---|---|
| Conversion | The host writes each row in the row's unit and converts nothing. The device converts to its hardware |
| Frames | A camera's frames leave on the CSI-2 link, never through the door. The host stamps each frame at its start of frame |
| Samples | A loop's samples are served in the `SAMPLES` region, where the device lists one |
| Proof | `nxs -t i2c -b <bus> -a <door> run check` proves a door against the description it serves (§13) |

## 2. I²C transactions

The host is the bus's one controller, and the device never masters the host's bus. A device masters its own bus while a commit runs, never the host's.

| Rule | Requirement |
|---|---|
| Address | 7-bit, fixed per door |
| Bus speed | Standard-mode and Fast-mode, 400 kHz at most |
| Clock stretching | None |
| Register pointer | 16 bits, the first two data bytes of a write, high byte first |
| Write | `[addr W] [pointer high] [pointer low] [data …]`. Data byte k lands at the pointer plus k |
| Pointer alone | A write with no data moves the pointer alone. A write of one pointer byte addresses `0x00NN` |
| Read | A write of the two pointer bytes, then a read under a repeated start. Byte k serves the pointer plus k. One transaction carries any number of these pairs, and each read serves from its own pointer |
| Read with no pointer | Reads from `0x0000` |
| Auto-increment | By one per byte, on reads and writes. The pointer wraps from `0xFFFF` to `0x0000` |
| Read length | Any |
| Write length | At most 258 bytes: 2 pointer bytes and 256 data bytes, 64 staged cells |
| Latch | A read whose first byte lies below `0x0100` snapshots the header at that byte. Every header byte in that read serves from the snapshot |
| Static spans | Every region outside the header serves in place |
| When a write lands | At the transaction's stop |
| Cut transaction | A staging write the bus cuts applies nothing, since the device applies only on the `COMMIT` byte. The cells it landed stay staged until the host commits or discards |
| `STATE` | One byte, written atomically |
| Acknowledge | The device ACKs every transaction, through a run too, and serves BUSY in `STATE` while a run lasts. A door with a `STORE` region NAKs a chunk write while it still takes the last chunk, and the host writes the chunk again (§12) |
| Bus clear | The host never clocks the bus to clear it |

The device serves `0xFF` only where a cell's or a record field's encoding names it, such as a `RUN_INDICES` byte that names no run value. A `STATE` value outside 0 to 3 is the device's fault.

## 3. The header

The header is the one fixed layout of the interface, `0x0000` to `0x00FF`. A host reads it in one latched transaction and finds everything else through it. Every byte not listed reads 0 and ignores writes.

| Address | Cell | Width | Access | Content |
|---|---|---|---|---|
| `0x0000` | `MAP_ID` | u8 | RO | `0xC4` |
| `0x0001` | `DOOR` | u8 | RO | `1` the device's main door, `2` a driver door one host kernel driver owns |
| `0x0002` | `STATE` | u8 | RO | `0` INERT, `1` READY, `2` BUSY, `3` FAULT (§8) |
| `0x0003` | `ERROR` | u8 | RO | The positive errno of the commit that last ended FAULT, else 0. The next accepted `COMMIT` clears it |
| `0x0004` | `FW_VERSION_MAJOR` | u8 | RO | The device's firmware or bitstream version, major |
| `0x0005` | `FW_VERSION_MINOR` | u8 | RO | Its minor |
| `0x0006` | reserved | u8 | RO | `0` |
| `0x0007` | reserved | 3 | RO | `0`. A host reads the mode and the stream state in the `LIVE` cells of the personality's `MODE` and `STREAM` rows |
| `0x000A` | `APPLY_COUNT` | u8 | RO | Commits that ended READY with a row applied, wrapping from 255 to 0 |
| `0x000B` | `FAULT_COUNT` | u8 | RO | Commits that ended FAULT, wrapping from 255 to 0 |
| `0x000C` | `OUTPUT_COUNT` | u8 | RO | Fields of the running loop's sample, 0 without a loop |
| `0x000D` | `SAMPLE_SIZE` | u8 | RO | Bytes of one sample record's data, at most 110 |
| `0x000E` | `SAMPLE_COUNT` | u16 | RO | Wrapping count of samples the loop produced |
| `0x0010` | `RUN_MS` | u16 | RO | The time the commit of the staged rows takes, in milliseconds (§8). Painted at every staging write, and 9 ms, the empty set's, with nothing staged. While `STATE` reads BUSY, the bound left of the run in flight |
| `0x0012` | `PARAM_COUNT` | u16 | RO | Rows this door serves |
| `0x0014` | `ROW_CAPACITY` | u16 | RO | Rows the `CELLS` region holds, 1 to 1024 |
| `0x0016` | `PERSONALITY_COUNT` | u8 | RO | Personalities this door serves, 1 to 8. 0 at a driver door with no personality running |
| `0x0017` | `REGION_COUNT` | u8 | RO | Entries of the region table, 3 to 16 |
| `0x0018` | `MODULE_KIND` | u8 | RO | The device's class, a code a host prints: `1` POD stores and runs personalities, `3` FIXED serves a ROM, `4` MODULE runs schedules |
| `0x0019` | reserved | u8 | RO | `0` |
| `0x001A` | `VM_STATE` | u8 | RO | An NXS Pod's VM state, 0 elsewhere |
| `0x001B` | `RUNNER_STATE` | u8 | RO | An NXS Pod's sample runner state, 0 elsewhere |
| `0x001C` | `STORE_COUNT` | u8 | RO | Retired, reads `0`. The address stays reserved. A host reads the store in `STORE_DIRECTORY` (§12) |
| `0x001D` | `ACTIVE_SLOT` | u8 | RO | Retired, reads `0`. The address stays reserved. A socket's entry reads RUNNING while its image runs (§12) |
| `0x001E` | `DESCRIPTOR_EPOCH` | u8 | RO | Wrapping count of changes of the description the door serves, so a host re-reads it when it moves |
| `0x001F` | `FW_VERSION_PATCH` | u8 | RO | The device's firmware or bitstream version, patch |
| `0x0020` | `CLICK_ADDR` | u8 | RO | The bus address of the sampling personality an NXS Pod runs, 0 elsewhere |
| `0x0021` | `VM_ERROR` | u8 | RO | An NXS Pod's VM error byte, 0 elsewhere |
| `0x0022` | `PROBE_RETRIES` | u8 | RO | An NXS Pod's failed probe attempts since its personality last started, wrapping past 255 to 0. 0 elsewhere |
| `0x0023` | `STATUS` | u8 | RO | Poll bits: bit 0 a sample is ready, bit 1 the VM is in error, bit 7 the runner runs. Bit 2 is set while an NXS Module runs steady |
| `0x0024` | `CALIBRATION_EPOCH` | u8 | RO | Wrapping count of calibration applies, 0 elsewhere |
| `0x0025` | reserved | u8 | RO | `0` |
| `0x0026` | `RELEASE` | 4 | RO | `01 04 00 00`, release 1.4.0: MAJOR, MINOR and PATCH one byte each in address order, then 0 |
| `0x002A` | `DESC_SIZE` | u32 | RO | Bytes of the description (§5) |
| `0x002E` | `DESC_PAGE` | u16 | RW | The 32 KB page the description window serves, 0 at power-on |
| `0x0030` | `COMMIT` | u8 | WO | `1` applies the staged set, `2` discards it (§8) |
| `0x0031` | `PROBE` | u8 | RO | The verdict of the last probe of the door's personality, below. 0 on a device that runs no probe |
| `0x0040` | the command block | 11 | mixed | An NXS Pod's `CMD_ARG`, `CMD`, `CMD_ERROR`, `CMD_COUNT`, `UPLOAD_SIZE`, `DFU_PHASE`, `DFU_ACK`, `PROC_STATE`, `PROC_DETAIL` and `SESSION`, as the Interface Description §6 lays them out. 0 on a device without a `STORE` region |
| `0x0080` | `REGION_TABLE` | 128 | RO | `REGION_COUNT` entries of 8 bytes (§4) |

`RELEASE` names the release whose interface the device serves, its MAJOR at `0x0026`, its MINOR at `0x0027` and its PATCH at `0x0028`. A host reads a door of its own MAJOR at any MINOR and PATCH, and refuses another MAJOR. Within a MAJOR the header's cells, the region types, the record types and the ids only grow into reserved space. A host ignores a cell, a region type, a record type or an id it does not know. A 1.3 host therefore reads a door of a later 1.x release, and a 1.3 device serves every later 1.x host.

A new cell in a reserved span rides a MINOR. So does a new region type, record type, parameter id, port type, law family or command. A layout move, a removal or a change of a meaning is a MAJOR. A tool reads an NXS Pod of a later release of its MAJOR. It leaves the firmware as it is where no camera port reaches the NXS Pod.

| Constant | Value | Meaning |
|---|---|---|
| `MAP_ID` | `0xC4` | Served at `0x0000` by every door |
| `RELEASE` | `01 04 00 00` | The four bytes at `0x0026`, release 1.4.0 |
| `MAP_LATCH_SIZE` | `0x0100` | Bytes a read latches at its first byte |
| `ROW_CAPACITY_MAX` | 1024 | Rows the `CELLS` layout allows |
| `REGION_TABLE_MAX` | 16 | Entries the table holds |
| `ROW_SIZE` | 64 | Bytes per parameter row of the description |
| `DESC_PAGE_SIZE` | 32768 | Bytes the description window serves per page |
| `BOUND_LATENESS_MS` | 5 | The lateness an NXS Pod adds to a record's bound in `RUN_MS` |
| `ROW_UNREAD` | `0x80000000` | The `LIVE` a read-only row may serve before its first reading |

`PROBE` serves the probe verdict, how the last run of a personality's `probe()` ended. The main door serves the sampling personality's verdict, and a driver door serves the camera personality's. The probe is the personality's identity check. Its image header carries the probe strength, which names what a passed probe proves:

| Strength | Name | The probe asserts |
|---|---|---|
| 0 | presence | An acknowledge alone |
| 1 | signature | Datasheet reset values that no other shipped personality's part shares |
| 2 | id | A register that names the part, such as a WHO\_AM\_I or a chip ID |

The device serves a passed probe as the verdict of its strength:

| Value | Verdict | Meaning |
|---|---|---|
| 0 | UNKNOWN | The probe has not run since the boot or since the last upload, or a configure the door took has not ended it yet |
| 1 | SILENT | No device acknowledged a transaction of the probe |
| 2 | MISMATCH | A device acknowledged a transaction of the probe, and the probe failed, so the device is another part |
| 3 | ANSWERS | A presence probe passed. The personality cannot tell the part |
| 4 | CONSISTENT | A signature probe passed |
| 5 | IDENTIFIED | An id probe passed |

A stream has no acknowledge, so a stream read that delivered bytes counts as an acknowledged transaction. The main door's `PROBE` reads UNKNOWN from an upload of a sampling image until the next probe ends. An `ACTIVATE`, a run and a reset hold it the same way.

## 4. The region table

The table at `0x0080` names every region the door serves. A host hard-codes no address outside the header: it reads the table once and addresses each region by its base. An entry is 8 bytes:

| Offset | Field | Bytes | Content |
|---|---|---|---|
| 0 | `TYPE` | u8 | The region's type, below |
| 1 | `FLAGS` | u8 | Bit 0: the region takes writes. On a `DEVICE` entry bits 1 to 4 list its sub-regions (§12). The other bits read `0` |
| 2 | `BASE` | u16 | The region's first address, a multiple of 256 |
| 4 | `SIZE` | u16 | The region's bytes |
| 6 | reserved | 2 | `0` |

| `TYPE` | Region | Who serves it | Content |
|---|---|---|---|
| 1 | `CELLS` | every door | The live cells of every row (§7) |
| 2 | `DESCRIPTION` | every door | The window onto the description (§5) |
| 3 | `SAMPLES` | a door with a loop | The latest sample and the sample queue (§12) |
| 4 | `STORE` | an NXS Pod's NXS Pod door | The personality store, the upload and firmware chunks and the model (§12) |
| 5 | `DEVICE` | every door | The serial, and at a main door the build, then the sub-regions its entry lists (§12) |
| 6 | `OUTPUTS` | a main door that describes the device's outputs | The output rows and their generation (§12) |

A door lists each type at most once, `CELLS`, `DESCRIPTION` and `DEVICE` always, and the others where it serves them. A driver door lists those three alone. Regions do not overlap one another or the header. A region's cells past what the door serves read 0, and a write there changes nothing. The order of the entries is the device's. NXS devices place their regions at the bases below, and a maker's device may place its own anywhere above `0x00FF`:

| Region | Base | Size |
|---|---|---|
| `CELLS` | `0x1000` | 20 × `ROW_CAPACITY`, 1280 bytes on an NXS Pod, 20480 on a device of 1024 rows |
| `DEVICE` | `0x6000` | `0x0400` |
| `SAMPLES` | `0x6400` | `0x0200` |
| `STORE` | `0x6600` | `0x0800` |
| `OUTPUTS` | `0x7000` | `0x0400` |
| `DESCRIPTION` | `0x8000` | `0x8000` |

## 5. The description

The description is what a host reads once to learn a door: every personality's records, and the device's own ports, programs and values. The device serves it through the `DESCRIPTION` window, 32 KB per page, page `DESC_PAGE`. `DESC_SIZE` says how many bytes there are. A description under 32 KB reads at page 0 in one transaction. A larger one reads page by page under the host's bus lock: the host writes `DESC_PAGE`, reads the window, and repeats. `DESCRIPTOR_EPOCH` changes whenever the description changes, so a host that reads the epoch before and after its read knows the bytes are one description.

The description is a sequence of trailers, one per personality in the order of `PERSONALITY_COUNT`. A trailer is a count byte, then that many records. A record is a type byte, a u16 length and the bytes:

| Type | Record | Who carries it | Content |
|---|---|---|---|
| 6 | `IDENTITY` | every personality | The 64-byte record: the hardware address, the firmware version it was built against, a serial, the `COMPATIBLE` and the `PRODUCT`. The layout is the Interface Description §10 |
| 13 | `PARAMS` | every personality | One 64-byte row per parameter (§6) |
| 24 | `ROW_VALUES` | a personality with an enum row whose values do not fit inline (§6) | The row's index in its trailer's `PARAMS` record as u16, its value count as u16, then the values as u32, in the device's order |
| 14 | `OUTPUTS` | a personality with a loop | One 64-byte row per sample field: name, unit, semantic, type, flags, count, position, scale and offset. The layout is the Interface Description §6.6 |
| 21 | `PRESENTATION` | every personality with rows | How the rows read: a display unit, a decimal exponent and names for an enum's values |
| 15 | `PORTS` | a personality a graph connects, and the device's own trailer | The typed ports its device offers. The device binds the image to the connector they name |
| 20 | `ENTRIES` | the device's own trailer, and a program a schedule runs | The programs an owner runs on the device, by name and by the value that selects each |
| 23 | `VALUES` | the device's own trailer, and a block with output values | Its output values. A device's own trailer names a header cell of its door, a personality's names its row |
| 12 | `CAMERA_MAP` | a camera personality | The camera family's law, its mode table, its bounds and its part probe, laid out in §6.1 |
| 5 | `INSTANCE_CAL` | a personality that takes a calibration | The size and the layout of its calibration record, and its procedures' names (§12) |
| any other | a family's records and the rest of a compiled image's records | a personality compiled by the tool | A device serves a trailer whole, its family's records included (§6.1). A host skips a record it does not read |

Rows are numbered from 0 across the trailers in record order: the first personality's `PARAMS` rows come first, the second's follow. A row's `FLAGS` carries the index of its trailer, so a host tells the owner of any row. The personality a driver door serves comes first at the main door, so both doors agree on its rows' indices.

The device's own trailer comes last. It holds an `IDENTITY` record naming the device with its firmware version and a `PARAMS` record of its own rows. Its `PORTS`, `ENTRIES` and `VALUES` records carry its ports, its programs and its output values. `PERSONALITY_COUNT` counts it, and its rows' owner bits carry its index. An NXS Pod's trailer names its `ser` and `head` connectors, its `mikrobus` socket, its `can` and `serial` buses and its `alive` value, its door's `STATE`. Its programs are `upload` and `firmware`.

A port's `TYPE` is a `PortType` of the Interface Description §10.1. Values 0 to 11 are the shipped types, among them `gpio`, 11, a logic line such as a reset or a trigger. Value 12, `FRAMES`, is the camera family's port a camera's frames reach their consumers through: it solves no attribute, and one output feeds many inputs. Value 13, `RECORDS`, is a stream of records of one size, the port an NXS Pod's samples reach their consumers through. It solves no attribute either, and one output feeds many inputs.

Value 13, `RECORDS`, is a stream of records of one size, and value 14, `BYTES`, a stream of bytes whose layout its payload names. A `BYTES` output also feeds a `FRAMES` input. Value 15, `RUN`, is an execution port: a node's bus that runs the blocks placed on it. The three solve no attribute.

Values `0xE0` to `0xFE` are the types a family outside the SDK registers. A host refuses a family that registers a value outside that range or one another family registered. A cam personality's `LAWS` record opens with its law family's id: 1 to 3 the shipped families, 128 to 254 a family outside the SDK.

An NXS Pod serves the personalities it runs. Its NXS Pod door's first trailer is the camera personality's, the running sampling personality's follows, and the NXS Pod's own trailer comes last. The store holds one image per socket. A socket's `StoreSocket` number says its kind and names the directory entry that describes it, and a socket the device does not have reads EMPTY. The sockets 0 to 15 hold an image, and 16 to 31 a file:

| `StoreSocket` | Socket | What it holds | Who has it |
|---|---|---|---|
| 0 | `CAMERA` | An `ENTRIES` image, the camera personality the camera door serves | an NXS Pod |
| 1 | `CLICK` | A `LOOP` image, the Click personality the main VM runs | an NXS Pod |
| 2 | `SCHEDULE` | A graph image, a `SCHEDULE` image whose trailer carries `GRAPH_SCHEDULES`: an NXS Module's own personality, which its executor runs | an NXS Module |
| 3 to 7 | `IMAGE_0` to `IMAGE_4` | An image a graph image names, an NXS Hub program or a camera personality, found by name and CRC-32 | an NXS Module |
| 8 | `IMAGE_5` | As `IMAGE_0` | an NXS Module of 32 sockets |
| 9 | `SCHEDULE_1` | As `SCHEDULE`, a second graph image | an NXS Module of 32 sockets |
| 10 to 15 | none | Reserved for images | none |
| 16 to 31 | `FILE_0` to `FILE_15` | A file the device writes to its own flash, named by its label | an NXS Module that serves the socket's `file_<n>_max` |

An image's execution model, a configure then a stream or a configure then a loop, is its declaration. It names the socket the image takes on an NXS Pod. The device binds the image to the connector whose type matches the image's own `PORTS` record. A `csi` connector lands on the head that carries CSI lanes, a `mikrobus` port on the mikroBUS socket. `SAVE` replaces the image the socket held. An image no socket of the device takes is refused with `ENOTSUP`.

On an NXS Module a graph image takes the SCHEDULE-kind socket that holds an image of its name, else the first empty one. The SCHEDULE-kind sockets are `SCHEDULE` and `SCHEDULE_1`. Every other image takes the IMAGE socket by the same rule. A name past the sockets of its kind is refused with `ENOSPC`. The executor finds each image a block names by its name and the CRC-32 its `STORE_CRC` cell serves. A camera personality loaded while another streams is refused with `EEXIST`, and the host's refusal names the connector.

A graph image's `GRAPH_PORTS` record states each csi output of its blocks, its lanes and its lane rate, one 32-byte row each (Interface Description §10.1). An image whose record breaks the rules there does not parse, and the executor reads no row.

The driver door serves the trailer of the personality its host kernel driver owns alone. With none running it serves `PERSONALITY_COUNT` 0 and reads INERT. A stored personality that does not run serves no trailer. It shows in its socket's `STORE_DIRECTORY` entry and `STORE_CRC` cell alone.

An NXS Camera or a maker's device serves a ROM. The tool compiles a personality's facts file into that ROM:

```sh
nxs personality records sdk/cam_personalities/imx900 --rom c
nxs personality records sdk/cam_personalities/imx900 --rom hex
```

`--rom c` prints a C header, one `uint8_t` array per cell with its address and length. The cells are the header's constants, the region table and the description. `--rom hex` prints the same as a hex dump. The device serves each at its address byte for byte. Every other cell is the device's own: its version, its serial, and the state, values and ranges it paints at run time.

## 6. Rows and modes

One row of the `PARAMS` record is 64 bytes:

| Offset | Field | Bytes | Encoding |
|---|---|---|---|
| 0 | `NAME` | 16 | ASCII, 1 to 15 characters, NUL-padded, byte 15 NUL |
| 16 | `UNIT` | 6 | ASCII, NUL-padded, empty for an enum row |
| 22 | `ID` | u16 | The parameter id, a family byte above an id within the family (below). `0` is a custom row a host offers by name |
| 24 | `TYPE` | u8 | Bit 0: a range of min, max and step, else an enum. Bit 1: signed values. Bit 2: an enum's inline values are u32, else u16. Bit 3: the enum's values are in a `ROW_VALUES` record |
| 25 | `KIND` | u8 | How a commit of the row runs: `0` APPLY, `1` RUN, `2` GATE. `3` is retired and refused |
| 26 | `FLAGS` | u8 | Bit 0: read-only, the device paints the row. Bit 1: reserved, `0`. Bit 2: the graph's owner sets the row. Bits 5 to 7: the index of the trailer that owns the row |
| 27 | `COUNT` | u8 | An enum row's value count, 16 at most inline, 8 when 32 bits wide, `0` with a `ROW_VALUES` record. `3` for a range row |
| 28 | `DEFAULT` | u32 | The value the row takes when the device configures its hardware, two's complement when signed |
| 32 | `VALUES` | 32 | A range row holds min, max and step as three u32, then `FRESH_MS` as a u16. The run values of its device-read minimum and maximum follow as a u8 each. A custom row's staged run value follows as a u8, then 15 zero bytes. An enum row holds `COUNT` values as u16, or as u32 when `TYPE` bit 2 is set, the rest 0 |

An inline u16 value reads in the cells as a u32 with its upper bytes 0, never sign-extended. An enum whose values do not fit inline carries them in a `ROW_VALUES` record. That is an enum of more than 16 values, or of 9 or more when one passes 16 bits. The record names the row by its index in its own trailer's `PARAMS` record, counted from 0.

A personality's enum row on an NXS Pod holds 16 values at most, the cap of its VM's parameters. The NXS Pod's own `can_node_id` row carries its 127 values in a `ROW_VALUES` record. A device that serves a ROM carries an enum of any count in its `ROW_VALUES` record.

A device describes every parameter it serves in its rows. A host learns them from the rows alone and offers each by its name, unit, range or values. The id is the row's meaning, what a host drives without knowing the device. A host drives a mode switch by `MODE` and the stream gate by `STREAM`. A row with id `0` is the device's own, described the same way and offered by name.

A camera personality's custom APPLY range row names the run value its commit stages in the byte at offset 48. The byte holds the run value's index plus one, and 0 names none. The device writes the row's value to that run value and commits it with no law.

A camera personality is refused at load with `EBADF` when that byte sits on a signed row. So is one whose byte sits on any other row than a custom APPLY range row, or names a run value past the image's. The same refusal holds for a run value the camera law stages, and for one run value two rows name.

A boolean is an enum of two values. A set of flags is one row per flag. A row whose valid values depend on another row is a dependent range. The device repaints its `MIN`, `MAX` and `STEP` when the other row moves. A `STEP` of 0 says the row takes no value now.

A read-only row may serve `ROW_UNREAD`, `0x80000000`, before its first reading. An unsigned read-only row keeps its `MAX` below that value.

**The freshness window.** An APPLY range row may carry `FRESH_MS`, the u16 at offset 44, 0 for no window. While the gate is open, the host commits the row again within `FRESH_MS` of its last commit that ended READY. Otherwise the device takes its safe state itself, and its GATE row's `LIVE` reads 0. The device keeps one deadline per windowed row and restarts it at each commit of the row that ends READY while the gate is open. When it runs out the device parks the gate, and the loop stops writing the hardware. The host restarts the hardware with a GATE 1 commit.

**The device-read bounds.** A range row may name the run values that hold the bounds its program read from the device. The byte at offset 46, `ROW_BOUND_MIN_AT`, names the minimum's, and the byte at 47, `ROW_BOUND_MAX_AT`, the maximum's. Each holds the run value's index plus one, and 0 leaves the row's own bound. After a run the NXS Pod's camera map paints `MIN` and `MAX` from those values, in the row's unit. They stay inside the row's own span and inside the camera law, so an exposure never passes its frame. A commit clamps to the same cells (§7).

Before a run configures the sensor, and for a row that names none, the cells read the row's own range. So do the cells of a row whose read minimum passes its maximum or leaves its span. A camera personality is refused at load when a bound names a run value past 16, or sits on a signed row.

A personality with a windowed row and no GATE row to park is refused at load. So is a sampling personality whose PARAMS record carries another row count than its parameter count. A camera personality is refused at load when its `ROW_VALUES` records do not pair one to one with its rows that set `TYPE` bit 3. So is one with a `ROW_VALUES` record whose count passes its bytes, or a row of `KIND` 3 or with `FLAGS` bit 1 set.

A personality with a windowed row serves a GATE row.

**The id registry.** The id's high byte names its family, and its low byte the id within the family. A family owns its id space, and the kind and the unit stay bound to the id within its family. A host offers a row of a family it does not know by its name, as it offers a custom row. Family bytes 4 to 127 and 255 are reserved.

| Family | Name | Rows |
|---|---|---|
| 0 | generic | The meanings any device serves, below |
| 1 | camera | A camera personality's rows (§6.1) |
| 2 | NXS Pod | An NXS Pod's own rows, the Interface Description §4.5 |
| 3 | actuator | A drive's rows (§6.2) |
| 128 to 254 | a family outside the SDK | Its own rows, as for a law family (§5) |

The generic family:

| Id | Name | Unit | Kind | Values |
|---|---|---|---|---|
| `0x0000` | `CUSTOM` | the row's own | the row's own | A host offers the row by its name |
| `0x0001` | `STREAM` | | GATE | `0` standby, `1` streaming or sampling. A personality that serves one has a gate, and every camera personality serves one |
| `0x0002` | `MODE` | | RUN | The mode in effect, one of the personality's modes |
| `0x0003` | `SAMPLE_RATE_HZ` | `Hz` | RUN | A sampling personality's rate |
| `0x0004` | `TEMPERATURE_DC` | `dC` | APPLY | Signed and read-only, `ROW_UNREAD` before its first reading |
| `0x0005` | `MOUNT_ORIENTATION` | | APPLY | The mount rotation of the sensor's frame, a rotation code 0 to 23 |
| `0x0006` | `ENABLE` | | GATE | `0` parked in the safe state, `1` enabled |
| `0x0007` | `STATE` | | APPLY | Read-only, the personality's state codes, named in `PRESENTATION` |
| `0x0008` | `FAULT` | | APPLY | Read-only, the device's fault codes, `0` for none, named in `PRESENTATION` |

A device serves only the rows its description carries. A device without a temperature sensor serves no temperature row, and a personality with nothing to start serves no gate row.

### 6.1 The camera family

A camera personality's family facts live in its own records. `CAMERA_HEAD`, type 17, carries how its head answers on its bus, its default mode and its trigger flags. `CAMERA_MAP`, type 12, carries the camera law with the mode table, one law row per mode, three u16 bounds and the part probe. `CAMERA_HEAD`'s layout is the Interface Description §10. The camera family's ids:

| Id | Name | Unit | Kind | Values |
|---|---|---|---|---|
| `0x0101` | `EXPOSURE_US` | `us` | APPLY | The exposure in microseconds |
| `0x0102` | `FRAME_RATE_MFPS` | `mfps` | APPLY | The rate in thousandths of a frame per second. The device applies the frame of its period |
| `0x0103` | `GAIN_MDB` | `mdB` | APPLY | The gain in millidecibels |
| `0x0104` | `BLACK_LEVEL_DN` | `DN` | APPLY | The black level at the mode's bit depth |
| `0x0105` | `FLIPS` | | APPLY | `0` to `3`: bit 0 mirrors left to right, bit 1 top to bottom |
| `0x0106` | `TEST_PATTERN` | | APPLY | The device's codes, `0` first for off |
| `0x0107` | `TRIGGER` | | RUN | `0` free run, `1` fast, where the pulse width is the exposure, `2` sequential. `3` and up are the device's own |
| `0x0108` | `LINE_TIME_NS` | `ns` | RUN | The line time the device runs its lines at, a pair's longest line. The graph's owner sets it, `FLAGS` bit 2 |
| `0x0109` to `0x010B` | `FOCUS_POSITION`, `APERTURE`, `ZOOM` | `step`, `f*100`, `x*100` | APPLY | Reserved |
| `0x010C` | `PART` | | APPLY | Read-only, the part of the sensor on the head: `0` unknown, `1` colour, `2` monochrome |
| `0x010D`, `0x010E` | `AUTO_EXPOSURE`, `AUTO_WHITE_BALANCE` | | APPLY | Enums, the image processor's automatic exposure and white balance: `0` off, `1` on |
| `0x010F` | `TRIGGER_OFFSET_NS` | `ns` | APPLY | Read-only, what the head adds to the pulse's low time under the fast trigger, at the mode and the line in effect. The row names the run value that holds it at `ROW_BOUND_MIN_AT` and `ROW_BOUND_MAX_AT` |

A head that takes no trigger serves no trigger row. The pulse reaches a head on a logic line, a `gpio` port of a `PORTS` record. A trigger source that drives one is a node of its own, and release 1.4 runs no program for it. An NXS Pod reads the part with the personality's part probe at boot and in its first configure. It serves UNKNOWN until a read names one. A device that serves a ROM paints its own part.

**The `CAMERA_MAP` record.** N is its mode count. A host finds the mode table, the bounds and the probe from N alone:

| Offset | Field | Bytes | Encoding |
|---|---|---|---|
| 0 | `MODE_COUNT` | u8 | N, 16 at most |
| 1 | `GAIN_FACTOR` | u16 | The gain's capture units per decibel, never 0 |
| 3 | `RUN_INDICES` | 12 | The run-value index of each value a commit stages, `0xFF` for none, in the order below |
| 15 | `GAIN_MIN`, `GAIN_MAX`, `GAIN_STEP` | 3 × u16 | The gain's range in capture units |
| 21 | `FRAME_LENGTH_MAX` | u32 | F\_max, the longest frame in lines (§7.1) |
| 25 | `EXPOSURE_MIN` | u32 | E, the exposure floor in lines |
| 29 | `EXPOSURE_MARGIN` | u16 | G, the margin in lines |
| 31 | the law rows | 8 × N | Per mode in table order, `LINE_TIME_NS` as u32, then F\_floor in lines as u32 |
| 31 + 8N | the mode table | 16 × N | One row per mode, below |
| 31 + 24N | `BOUND_MS` | 3 × u16 | The longest run of an APPLY, a RUN and a GATE, in ms |
| 37 + 24N | `PART_COUNT` | u8 | The part probe's codes, 8 at most. `0` for no probe, and the record ends there |
| 38 + 24N | the part probe | 22 + 5 × `PART_COUNT` | The register the probe reads, then the register that wakes the head, then each code |

`RUN_INDICES` names the action, the exposure, the frame length, the gain, the trigger and the test pattern. The line time, the mode, the frame period, the black level, the flips and the part follow. A head that converts in its own logic names none.

The probe's register is its address as u16, its width and byte order as u8 each, then its mask as u32. The wake register follows, its address as u16, `0xFFFF` for none, then its width and byte order. Then come the values written before and after the read as u32 each, and the settle after each write in ms as u16. Each code is a u32 value, then the part it names as u8. A record that ends after the mode table carries no bounds and no probe, and the device takes its default bounds.

**The mode table** is part of the `CAMERA_MAP` record, one 16-byte row per mode, `MODE_ENTRY_SIZE` bytes:

| Offset | Field | Bytes | Encoding |
|---|---|---|---|
| 0 | `WIDTH` | u16 | Pixels |
| 2 | `HEIGHT` | u16 | Lines |
| 4 | Reserved | u8 | `0`. The `DATA_TYPE` code states the depth |
| 5 | `LANES` | u8 | CSI-2 lanes the mode drives |
| 6 | `RATE_MBPS` | u16 | The lane rate in Mbps |
| 8 | `DATA_TYPE` | u8 | The CSI-2 data type code of the stream, as the packet header carries it: RAW10 `0x2B`, YUV422\_8 `0x1E`. The code states the bits of one sample and of one pixel on the CSI-2 link, below |
| 9 | `FLAGS` | u8 | Bit 0: the default row. Bit 1: the row takes the trigger conversions |
| 10 | `FPS_MAX_MILLI` | u32 | The rate of the mode's shortest frame, in thousandths of a frame per second |
| 14 | `MODE_VALUE` | u8 | The value that selects the row in the `MODE` row, what the row's `LIVE` reads in the mode |
| 15 | `PIXEL_PHASE` | u8 | The Bayer order of a RAW mode before any flip: `0` RGGB, `1` GRBG, `2` GBRG, `3` BGGR. `0xFF` for a mode with no Bayer order. Every other value is reserved for the sample order of another data type |

One row carries bit 0 of `FLAGS`, and a host takes the first flagged row, else row 0. A host reads the mode count from the record. The Bayer order in effect is `PIXEL_PHASE` XOR the `FLIPS` value. The table never changes while the device is powered.

**The data type codes.** A mode's depth is the sample bits of its `DATA_TYPE` code. A lane rate divides by the code's pixel bits, the bits one pixel takes on the CSI-2 link:

| Code | Name | Sample bits | Pixel bits |
|---|---|---|---|
| `0x2A` | RAW8 | 8 | 8 |
| `0x2B` | RAW10 | 10 | 10 |
| `0x2C` | RAW12 | 12 | 12 |
| `0x2D` | RAW14 | 14 | 14 |
| `0x2E` | RAW16 | 16 | 16 |
| `0x18` | YUV420\_8 | 8 | 12 |
| `0x1E` | YUV422\_8 | 8 | 16 |
| `0x1F` | YUV422\_10 | 10 | 20 |
| `0x22` | RGB565 | 5 | 16 |
| `0x24` | RGB888 | 8 | 24 |

An RGB565 pixel's red and blue samples take 5 bits each, and its green sample 6. A device may state a code the table does not name. A host that needs the depth of such a mode refuses the mode by its code.

### 6.2 The actuator family

A drive's setpoints are APPLY rows, its telemetry read-only rows, its control mode a RUN row and its `ENABLE` its GATE row. No shipped personality serves the actuator family yet. Its ids:

| Id | Name | Unit | Kind | Values |
|---|---|---|---|---|
| `0x0301` | `POSITION` | `mrad` | APPLY | Signed |
| `0x0302` | `VELOCITY` | `mrad/s` | APPLY | Signed |
| `0x0303` | `TORQUE` | `mN*m` | APPLY | Signed |
| `0x0304` | `CURRENT` | `mA` | APPLY | Signed |
| `0x0305` | `POSITION_MIN` | `mrad` | APPLY | Signed |
| `0x0306` | `POSITION_MAX` | `mrad` | APPLY | Signed |
| `0x0307` | `VELOCITY_LIMIT` | `mrad/s` | APPLY | From 0 |
| `0x0308` | `TORQUE_LIMIT` | `mN*m` | APPLY | From 0 |
| `0x0309` | `CURRENT_LIMIT` | `mA` | APPLY | From 0 |
| `0x030A` | `CONTROL_MODE` | | RUN | `0` position, `1` velocity, `2` torque, `3` current |
| `0x0311` to `0x0314` | `POSITION_MEASURED`, `VELOCITY_MEASURED`, `TORQUE_MEASURED`, `CURRENT_MEASURED` | as the setpoint | APPLY | Read-only and signed |

Each measured id is its setpoint's id plus `0x10`.

## 7. Cells and ranges

The `CELLS` region holds five arrays of `ROW_CAPACITY` u32 cells, consecutive, C the capacity:

| Array | Offset in the region | Access | Content of cell i |
|---|---|---|---|
| `LIVE` | 0 | RO | The value of row i in effect, in the row's unit. A signed row reads two's complement |
| `MIN` | 4C | RO | The lowest value row i takes in effect |
| `MAX` | 8C | RO | The highest value row i takes in effect |
| `STEP` | 12C | RO | The increment of row i in effect, 1 for an enum row, 0 while the row takes no value (§7) |
| `STAGED` | 16C | RW | The host's request for row i |

Cell i of each array is at the array's offset plus 4i. Cells at or past `PARAM_COUNT` read 0. A write of a `STAGED` cell there stores nothing, and the commit of its set ends FAULT with `EINVAL`. An enum row's range reads 0 to its count less one by 1.

A `STEP` of 0 says the row takes no value in the state in effect, and a commit of it ends FAULT. Every row reads it while the door reads INERT.

`MIN`, `MAX` and `STEP` describe each range row in the state in effect: the mode, and the values its dependent ranges follow. The device paints them, and the host computes nothing. A minimum rounds up and a maximum rounds down, so every value inside a range is one the hardware takes. `LIVE` reads inside its range, signed rows included. A read-only row's `ROW_UNREAD` before its first reading is the one value outside.

**Clamping.** A range value below `MIN` applies as `MIN`, and one above `MAX` as `MAX`. The applied value is `MIN + k × STEP` for a whole k, rounded down. An enum value off the row's list is refused, never clamped.

**Repaint.** The device repaints the ranges after every commit. Under an APPLY only a dependent range moves. A RUN repaints every range of the personality for the configuration it ran. APPLY rows take effect together, at one sample or frame boundary of the hardware.

### 7.1 The camera family's law

A camera personality's ranges follow the camera law of its `CAMERA_MAP` record. Let t be the line time in ns and F the frame in effect in lines. E is the exposure floor and G the margin, in lines. F\_floor is the mode's shortest frame and F\_max the longest, in lines. E, G, F\_floor and F\_max come from the record's law rows.

| Quantity | Formula |
|---|---|
| Exposure `MIN` | `ceil(E × t / 1000)` µs |
| Exposure `MAX` | `floor((F − G) × t / 1000)` µs, 0 when F ≤ G |
| Rate `MIN` | `round(10^9 / floor(F_max × t / 1000))` mfps, the rate of the longest frame |
| Rate `MAX` | `round(10^9 / ceil(F_floor × t / 1000))` mfps, the rate of the mode's shortest frame |
| Lines of v µs | `round(v × 1000 / t)` |
| Frame of a rate of r mfps | `round(round(10^9 / r) × 1000 / t)` lines, between F\_floor and F\_max |
| Exposure `LIVE` of L lines | `round(L × t / 1000)` µs, held inside `MIN` to `MAX` |
| Rate `LIVE` of a frame of F lines | `round(10^9 / round(F × t / 1000))` mfps, held inside `MIN` to `MAX` |

The exposure is a dependent range of the frame. It applies as whole lines, the nearest to the value, in place of the generic clamp. It clamps under the frame the commit applies less the margin, not under the painted `MAX`. That frame is the frame of the rate the same commit stages, else the frame in effect. Under an APPLY the exposure's `MAX` moves when the frame moves. A RUN repaints every range for the configured mode at its shortest frame.

Under any trigger but free run the pulse times the frame, so the rate row paints `STEP` 0. Under the fast trigger the pulse width is the exposure, so the exposure row paints `STEP` 0 too. An APPLY takes effect within one frame, under the sensor's group hold.

At power-on a camera's rate reads the default row's shortest frame and `line_time` the mode's line. Its exposure default sits under that frame less the margin, so a configure applies it as it is. A host brings a camera up with a GATE 0, the mode, the rate and a GATE 1.

A camera's RUN configures in standby, settles exposure and gain at their defaults and parks the sensor again. Its `TRIGGER` row is a RUN like any other, refused while the `STREAM` row reads 1. The park counts in the RUN's bound. A camera RUN paints its RUN bound plus its GATE bound plus the lateness, 3996 + 551 + 5 = 4552 ms on the IMX900.

## 8. Commits

A commit applies a set of rows together. The host stages the rows, the device paints how long their commit takes, the host commits and waits that long, then reads the verdict once.

**The staged set.** A write of a `STAGED` cell marks its row as staged. The device tracks the marked rows from one commit to the next. At the stop of every transaction that wrote a `STAGED` cell, the device paints `RUN_MS` for the marked set. A staging write marks every row whose cell it covers, so a host stages adjacent rows in one write and other rows in further writes.

`COMMIT` 1 applies the marked set and clears it. `COMMIT` 2 clears it and changes nothing else. A FAULT clears the set too.

A host writes `COMMIT` 2 after every failure between its first staging write and a taken commit, so no stale row rides the next. That is a staging write or a `RUN_MS` read the bus cut, and a cut `COMMIT` the counts say the device never took. A `COMMIT` write the bus cut leaves the host unsure whether the device took it. The host waits `RUN_MS`, reads `STATE` once, and reads the counts to tell.

A host commits under the `DESCRIPTOR_EPOCH` its row indices were read at. Step 1 reads `STATE` and the epoch in one header read. An epoch that moved ends the attempt. The host reads the description again before it commits, since an NXS Pod's indices move when the personalities it runs change.

A device never moves a row's index without moving the epoch. It moves the epoch once the new description and its rows are in place. A commit it took at the old epoch is judged against the rows it was staged for, or ends FAULT with `ESTALE`.

**The windows.** The host holds the bus from its first `STATE` read to its last, through any wait in step 1. A host runs one commit at a time on a device's doors, whichever door and whichever of its programs asks. Each step asks one thing of the device:

| Step | Host | Device requirement |
|---|---|---|
| 1 | Reads `STATE`, `RUN_MS` and `DESCRIPTOR_EPOCH` in one header read. It stages nothing while `STATE` reads BUSY. It may wait the `RUN_MS` it read once and read `STATE` again, and BUSY then ends the attempt with `EBUSY`. INERT refuses it, a moved epoch ends it as stale | Serves READY or FAULT outside a run, and in `RUN_MS` the bound left of a run in flight |
| 2 | Writes the `STAGED` cells of the rows it commits | Marks each row written and paints `RUN_MS` for the marked set before the next read |
| 3 | Reads `RUN_MS` | Serves its longest run among the marked rows' kinds plus its lateness, never below the record's bound plus `BOUND_LATENESS_MS` |
| 4 | Writes `COMMIT` 1 | Takes the marked set at the stop and turns BUSY |
| 5 | Keeps the bus and sends nothing for `RUN_MS` | Ends the run within its bound, counted from the `COMMIT` stop. A run that reaches its bound ends FAULT with `ETIME` |
| 6 | Reads `STATE` once | Serves READY, or FAULT with the errno in `ERROR`. BUSY then is the device's failure, which the host reports |

`RUN_MS` is the longest bound among the kinds of the marked rows plus the device's lateness. A RUN that parks the hardware at its end adds the GATE bound to its own. An NXS Pod derives it from the bounds its personalities' records carry, each kind's plus `BOUND_LATENESS_MS`, and 9 ms at least for an APPLY. A row whose record carries no bound applies at once and paints that 9 ms floor, a device row among them.

A maker's device paints its own longest run of those kinds plus its lateness, never below the record's bound plus 5 ms. The host waits exactly `RUN_MS` before its one `STATE` read, so `RUN_MS` never reads 0.

With nothing marked `RUN_MS` reads 9 ms, the APPLY floor. That is its value at power-on, after a discard and after every commit. A `COMMIT` 1 of the empty set still turns BUSY, and the device ends it within those 9 ms. The host reads and waits `RUN_MS` for the empty set as for any other. A host driver commits at most once per sample or frame of the hardware it drives.

**The run in flight.** While `STATE` reads BUSY, `RUN_MS` serves the bound left of the run in flight, its own bound less the time since the `COMMIT` stop. A host whose commits are ordered finds BUSY only where a run outlasts its bound, or another controller commits. A host may then wait that long once and read `STATE` once more. At the run's end `RUN_MS` serves the time of the marked set again, 9 ms with nothing marked.

**Kinds.** Every marked row shares one personality and one kind. A kind is the mechanism the commit runs by, so every device has the same three:

| Kind | Rows | What the device does | The gate row after |
|---|---|---|---|
| APPLY | a live parameter or a setpoint | Applies the rows together at one sample or frame boundary of the hardware | unchanged |
| RUN | `MODE`, a parameter that needs a reconfigure | Runs the configure once for the staged rows with every marked row at its value | unchanged |
| GATE | `STREAM`, `ENABLE` | Starts the hardware at 1 and parks it at 0 | the value |

A RUN leaves the gate row as it finds it. A RUN in standby ends in standby, and only a GATE 1 starts the hardware. A RUN is refused while the `STREAM` row of the personality that owns its rows reads 1.

A personality without a gate row has no gate and no standby state, and its RUN and APPLY commits are judged without the streaming rule. GATE is defined only where the row is served.

**The state machine.**

| From | Event | To | `STATE` path | Side effects |
|---|---|---|---|---|
| off | power-on | READY | none | The default configured in standby (§9) |
| off | power-on, the hardware fails | FAULT | none | `ERROR` holds the errno. A RUN commit of the default row retries |
| off | power-on, a driver door whose personality has not configured | INERT | none | `STEP` 0 on every row. A `COMMIT` is ignored until a RUN through the main door configures the personality |
| READY, FAULT | `COMMIT` 1, nothing staged | READY | BUSY, then READY | `ERROR` 0, within 9 ms. The counts and `LIVE` stay |
| READY, FAULT | `COMMIT` 1, a set a rule refuses (§11) | FAULT | BUSY, then FAULT | `ERROR` 22, `FAULT_COUNT` + 1. Nothing applies |
| READY, FAULT | `COMMIT` 1, a valid APPLY | READY | BUSY, then READY | The rows applied together, their `LIVE` repainted, `APPLY_COUNT` + 1 |
| READY, FAULT | `COMMIT` 1, a valid RUN | READY | BUSY, then READY | Every `LIVE` and range of the personality repainted, the gate row's `LIVE` as it was, `APPLY_COUNT` + 1 |
| READY, FAULT | `COMMIT` 1, a valid GATE | READY | BUSY, then READY | The gate row's `LIVE` takes the value, `APPLY_COUNT` + 1 |
| READY | a row's `FRESH_MS` window runs out | READY | none | The gate row's `LIVE` 0, the hardware in its safe state |
| BUSY | the run fails in the device's logic | FAULT | BUSY, then FAULT | `ERROR` the run's errno, `FAULT_COUNT` + 1, `LIVE` unchanged |
| BUSY | the run reaches its bound | FAULT | BUSY, then FAULT | `ERROR` 62, `ETIME`, `FAULT_COUNT` + 1 |
| any | `COMMIT` 2 | the same | none | The staged set cleared, `RUN_MS` 9 ms |
| BUSY, INERT | `COMMIT` 1 | the same | none | Ignored |
| any | `COMMIT` other than 1 or 2 | the same | none | Ignored |
| any | a write to a `STAGED` cell | the same | none | The row marked, `RUN_MS` painted at the stop, or at the run's end while BUSY |

`ERROR` clears when a `COMMIT` is accepted, before BUSY. `STATE` turns BUSY at once, and a cell written after it waits for the next commit. `APPLY_COUNT` advances on every commit with a non-empty set that ends READY, whether or not a value changed. A device that powers up configured never reads INERT. A main door always takes the device's own rows, so it never reads INERT.

## 9. Power-on

A device powers up READY in its default configuration, in standby where it serves a gate row, with its ranges painted. One whose hardware fails at power-up reads FAULT with the errno in `ERROR`, and a RUN commit of its default row retries.

An NXS Pod's main door powers up READY, since it always takes the NXS Pod's own rows. Its driver door reads INERT until a RUN through the main door configures the personality the driver door serves. While INERT every row reads `STEP` 0 and `LIVE` 0, a read-only row's first reading excepted, and a `COMMIT` there is ignored. Until that RUN the main door takes no value in the personality's APPLY and GATE rows, which read `STEP` 0 there too.

| Cell | Power-on value |
|---|---|
| `MAP_ID`, `DOOR`, `MODULE_KIND`, `RELEASE` | `0xC4`, the door, the class, `01 04 00 00` |
| `STATE`, `ERROR` | READY and 0, or FAULT and the errno when the hardware fails. INERT and 0 at an NXS Pod's driver door |
| `FW_VERSION_*` | The device's version |
| `PARAM_COUNT`, `ROW_CAPACITY`, `PERSONALITY_COUNT`, `REGION_COUNT` | The description's counts and the device's capacities |
| `APPLY_COUNT`, `FAULT_COUNT` | 0 |
| `DESCRIPTOR_EPOCH` | 0 on a device that loads no description at boot. An NXS Pod moves it once for each description change its boot makes, so it reads above 0 once a personality loads |
| `RUN_MS` | 9 ms, nothing staged |
| `DESC_SIZE`, `DESC_PAGE` | The description's size, 0 |
| `LIVE` | Each row's `DEFAULT` as the hardware applies it, held inside its range. The `STREAM` row reads 0, the `MODE` row the default mode, and a read-only row `ROW_UNREAD` before its first reading |
| `MIN`, `MAX`, `STEP` | Painted for the default configuration |
| `STAGED` | 0, nothing marked |
| `REGION_TABLE`, the description | The ROM, or the trailers of the personalities an NXS Pod runs |
| `SERIAL` | The device's serial |

A host brings a gated personality up with a GATE 0, its RUN rows, its APPLY rows and a GATE 1. A GATE 0 parks it.

## 10. Discovery and connections

A host reads a door's header and knows the door by `DOOR` and the device by its description. Every trailer carries a personality's records, and the device's own trailer comes last with its ports, its programs and its values. `MODULE_KIND` is the device's class, a code a host prints and needs for nothing else. A host reads a class it does not know as the device's own.

An NXS Pod's doors answer at the aliases the NXS Hub names for its link. The NXS Pod door is at `0x32` on link A and `0x34` on link B, the camera door at `0x33` and `0x35`. On a camera connector an NXS Camera sits on the connector's own bus and its door answers at `0x31`. Behind an NXS Hub the camera sits behind a MAX96793 serializer on one of the NXS Hub's links. The port's bring-up configures that serializer as it does an NXS Pod's, and the serializer translates the link's camera door alias to `0x31`.

An NXS Camera reads `MODULE_KIND` 3, the FIXED class, at a driver door with no NXS Pod door beside it. The kernel driver bound to a driver door reads the description at probe and builds one control per row of the personality it serves. Between the host's commits the daemon reads `STATE` and the `LIVE` cells about twice a second. On a synced pair it commits the follower's gain row when the leader's gain moves. A camera that runs another mode row than the declared one brings its link up at that row.

## 11. Refusals and errors

The device judges the whole staged set before it applies anything, and a refused commit applies nothing. The sets below end FAULT with `ERROR` 22, `EINVAL`:

| Refused set |
|---|
| Rows of two personalities, or of two kinds, in one set |
| A row at or past `PARAM_COUNT` |
| A row with the read-only flag |
| A row whose `STEP` reads 0 |
| A row whose `KIND` is above 2 |
| An enum value off its row's list, a `MODE` value of no mode among them |
| A RUN commit while the `STREAM` row of the personality that owns its rows reads 1 |
| A row the device cannot apply: an id of a family it does not convert, or a kind other than the id's |

A valid set the device cannot take, and a run that fails in the device's own logic, end FAULT with their errno. An NXS Pod's commits end with the values below, in the device's numbering. The Interface Description's table lists every errno of an NXS Pod (§12 there):

| Errno | Value | Meaning |
|---|---|---|
| `EINVAL` | 22 | A set that breaks a rule above |
| `EBUSY` | 16 | A valid set the device does not take while another of its transports holds it |
| `ESTALE` | 133 | A set whose personality the device replaced between the `COMMIT` and the run, its rows moved with the epoch |
| `EIO` | 5 | The hardware stopped answering on the device's own bus past its retries |
| `ETIMEDOUT` | 116 | A wait on the hardware timed out |
| `ETIME` | 62 | A run reached its bound |
| `EILSEQ` | 138 | A hardware read did not match the value the device expects |
| `ECANCELED` | 140 | A run was aborted |
| `EACCES` | 13 | A run whose program is sealed under another key than the device holds, refused before it runs |
| `EFAULT` | 14 | The device's logic faulted at a point no other errno names |
| `ENXIO` | 6 | A run whose program names no bus address or bus profile for its hardware |
| `EFBIG` | 27 | A run whose program is larger than the device's runner holds |
| `EPROTO` | 71 | A configure whose program raised an error code of its own |

Six values of the device's numbering differ from Linux's. `ETIMEDOUT`, `EILSEQ`, `ECANCELED` and `ESTALE` are above. `ENOTSUP` and `EBADMSG` are command results, which an NXS Pod reports in `CMD_ERROR`. The host translates all six by the Interface Description's table.

The host's own verdicts write no cell of the device. Its commit ends with `ENODATA` at a door that reads INERT, since the door serves no personality rows yet. It ends with `ESTALE` when the epoch moved. At a door that reads BUSY, it ends with `EBUSY`, at once or once the bound left in `RUN_MS` has passed.

## 12. Class regions

A device lists the regions below where it serves them. Their cells are laid out in the Interface Description, chapter 6, and summarised here.

**`SAMPLES`**, a door with a loop. The loop's output fields are the `OUTPUTS` record of the description, and each sample packs them in the record's order.

| Offset | Cell | Width | Content |
|---|---|---|---|
| +0x000 | `SAMPLE_RECORD` | 128 | The latest sample. A read latches it at its first byte |
| +0x100 | `SAMPLE_BURST` | 256 | The sample queue. A read that writes a u16 cursor after the pointer serves the records from that index |

The sample record holds a u64 latch time at 0, a u64 timestamp at 8 and a u16 sequence at 16. Its data follows at 18, at most 110 bytes. The burst holds the next index at 8, the count at 10, the record size at 11 and the pending count at 12. Its records follow from 14, each a u64 timestamp, a u16 sequence and the data.

**`STORE`**, an NXS Pod's NXS Pod door. The command block of the header drives it. A maker's device that updates out of band serves no `STORE` region. A write to `UPLOAD_CHUNK` or `DFU_CHUNK` while the device still takes the last chunk is NAKed at its second pointer byte. The host writes that chunk again.

| Offset | Cell | Width | Content |
|---|---|---|---|
| +0x000 | `STORE_DIRECTORY` | 128 | `STORE_SOCKETS_MAX`, 8, entries of 16 bytes, entry i the socket i (§5) |
| +0x080 | `STORE_CRC` | 128 | The CRC-32 of what socket i holds, a u32 for each of the 32 sockets, 0 for an empty socket |
| +0x100 | `UPLOAD_CHUNK` | 132 | One chunk of a personality upload |
| +0x200 | `DFU_CHUNK` | 132 | One chunk of a firmware image or a file |
| +0x300 | `FILE` | 64 | The record of the file the model partition holds, a FILE socket's during its file session |
| +0x400 | `STORE_DIRECTORY_UPPER` | 384 | 24 entries of 16 bytes, entry i the socket 8 + i. A device of 8 sockets reads 0 here |

An entry holds the socket's state at 0, the image's execution model at 1 and its size as u16 at 2. The image format's major and minor follow at 4, its row count at 6 and its output count at 7. The first 8 bytes of its name sit at 8.

The state reads `0` EMPTY, `1` HELD, or `2` RUNNING while the socket's image runs. An `ACTIVATE` of the `CLICK` socket answers before the runner reports, so an entry that read HELD reads HELD until the runner's next status. An entry that already read RUNNING keeps reading RUNNING, since the runner's last status still names that socket. A socket the device does not have reads EMPTY. A FILE socket's entry serves its state and the first 8 bytes of its label alone, every other byte 0, its size among them.

A file's load into a FILE socket holds the bytes to the file's SHA-256 at its finish, on either carrier. Over I²C the digest is the one `FILE` stages, and over Cyphal the one `LOAD_TO_SOCKET` carries (Interface Description §6.14).

The store's commands follow. `DELETE` and `ACTIVATE` name a socket in `CMD_ARG`, and `RUN_PROGRAM` a socket bit and a row there:

| `CMD` | Command | What the device does |
|---|---|---|
| 0 | `LOAD` | Runs the uploaded image, transient until a `SAVE` |
| 1 | `SAVE` | Keeps the loaded image in its socket, in place of what the socket held. The socket is the one its execution model takes, or on an NXS Module the IMAGE socket of its name. `CMD_ARG` 0. `ENOTSUP` for an image the device stores no socket for. `ENOSPC` when no IMAGE socket is free or the flash has no room. `ENODATA` with nothing loaded |
| 2 | `DELETE` | Empties socket `CMD_ARG`. `ENOENT` for an empty socket or one the device does not have |
| 3 | `CLEAR_STORE` | Empties every socket |
| 4 | `ACTIVATE` | Runs the image of socket `CMD_ARG`: `CLICK` on the main VM, `CAMERA` at the camera door, a SCHEDULE-kind socket's root on the executor. A `CLICK` entry that read HELD reads so until the runner's next status, and one that read RUNNING stays RUNNING. A root another socket holds keeps running. `ENOENT` for an empty socket, `EBADF` for an image that does not parse. A `CAMERA` image the camera run does not serve also answers `ENOEXEC`, `ENXIO` or `ENOTSUP`, and `ENOENT` where it lacks a record. `EBUSY` while a bring-up runs on the device, the schedule of any socket's root, since `VM_STATE` and `VM_ERROR` hold one verdict. A root that is up does not make the device busy |
| 22 | `RUN_PROGRAM` | Runs one forced program of a root an NXS Module runs, to its end. Bit 7 of `CMD_ARG` picks `SCHEDULE` or `SCHEDULE_1`, and bits 6 to 0 the row of its `GRAPH_PROGRAMS`. `CMD_ERROR` pends until the run ended, unless a write taken meanwhile holds it pending. `ENOENT` for an empty socket, a root that is not up or a row past the table. `EINVAL` for a row that is not `FORCED`. `EBUSY` while a bring-up runs, or where a camera's capture did not pause inside its bound. On I²C it answers `EBUSY` too while a session holds the device. Over Cyphal a request gets no reply while another transport holds a session, and one with no `parameter[0]` answers `EINVAL`. During a pull of the device it answers `STATUS_FAILURE` and leaves `cmd_error` pending. An NXS Pod answers `ENOENT` |

A host whose `SAVE` ends `ENOSPC` while the socket holds the image it replaces deletes the socket, saves again, and says so in one line. On an NXS Module that socket is the one that holds the image's name. An entry's name of 8 bytes may be the start of a longer one. There the host deletes the socket only where the type in the running image's records names the same personality. Otherwise it deletes nothing and ends in one line that names the socket. Over Cyphal, which serves the whole name, the host goes by the name alone.

At boot an NXS Pod serves its `CAMERA` image at the camera door and runs its `CLICK` image on the main VM.

**`DEVICE`**, every door. It holds the serial, and at a main door the build. Its entry's `FLAGS` lists the sub-regions the door serves: bit 1 `TIME_SYNC`, bit 2 `CALIBRATION`, bit 3 `DIAG` and bit 4 `CONTEXT`. A driver door serves the serial alone and reads 0 in the rest. A main door that lists none serves the serial and the build, and reads 0 in the rest.

| Offset | Cell | Width | Access | Listed by | Content |
|---|---|---|---|---|---|
| +0x000 | `SERIAL` | 12 | RO | always | The device's serial, most significant byte first, NUL-padded |
| +0x010 | `BUILD_INFO` | 64 | RO | a main door | The firmware's build record, NUL where the device serves none |
| +0x050 | `SEAL_CHECK` | 4 | RO | a main door | The check value of the key the firmware unseals a sealed section with, zeros where the device serves none |
| +0x060 | `KEYHASH` | 32 | RO | a main door | The KEYHASH of the image the firmware runs, the key its bootloader took, zeros where the device serves none |
| +0x0C0 | `TIME_SYNC` | 32 | RW | bit 1 | The device's clock relation to the host |
| +0x100 | `CALIBRATION` | 256 | RW | bit 2 | The running personality's calibration record |
| +0x200 | `DIAG` | 32 | RO | bit 3 | The device's diagnostic counters |
| +0x300 | `CONTEXT` | 128 | RO | bit 4 | The device's served copy of the port Context |

**`OUTPUTS`**, a main door that describes the device's own outputs. A device that lists none describes no output, and a host reads none. An NXS Pod lists none.

| Offset | Cell | Width | Content |
|---|---|---|---|
| +0x000 | `OUTPUTS` | 512 | 16 output rows of 32 bytes, one an output the device sends. A row whose door reads `0` holds no output |
| +0x200 | `GENERATION` | 16 | The first 16 bytes of the SHA-256 the tool computes over the generation the rows belong to, zeros for none. The cell reads zeros where the device states no generation, and there the Cyphal register `aliensense.nxs.generation` is absent |

A row names the output's door, its place there, its payload and its format. It names its source link, its Bayer order, its size and the range of its rate, and a CSI row's lane facts. Bytes 22 to 31 are reserved and read `0`. The Interface Description §6.16 lays the row out. A host reads `GENERATION` before and after the rows: equal values mean the rows are one description. The region serves the same bytes a Cyphal host reads in the registers `aliensense.nxs.outputs.<k>` and `aliensense.nxs.generation`.

The map carries one record stream on the sample cells, and the held personality says which records it carries. A depth picture rides a USB video function and never this map, so depth results reach a host over USB. The declaration's bytes are not served here.

**Calibration and procedures.** A calibration is a personality's own. Its `INSTANCE_CAL` record names the size and the layout of the record `CALIBRATION` serves, and the names of its procedures. `Cmd::PROC_START` starts the procedure whose place in the record `CMD_ARG` names, `ENOENT` for a place past its procedures. `PROC_STATE` and `PROC_DETAIL` report it, and `CMD_ERROR` carries its verdict. `Cmd::PROC_STOP` closes a procedure that collects until a host stops it. The command block's layout is the Interface Description §6.

## 13. Conformance

The bench is a host running the `nxs` tool, with the device on its own bus or behind an NXS Hub:

1. Connect the device.
2. Install the tool with `pipx install --force --system-site-packages --pip-args=--upgrade aliensense-nxs`.
3. Power-cycle the device.
4. Run `nxs -t i2c -b <bus> -a <door> run check`, with the door's bus and address.
5. Run the same with `--json` to keep the record.

The power-up check reads the state the device powered up in, so the check runs first after a power cycle. At an NXS Pod's driver door it judges that state while the door reads INERT. At an NXS Pod's main door it judges it at a fresh power-up, whatever the state. That is `APPLY_COUNT`, `FAULT_COUNT` and the `RUNS` counter of `DIAG` at 0.

`DESCRIPTOR_EPOCH` is no sign of one, since an NXS Pod moves it for each personality its boot loads. An NXS Pod door that a port's `up` or an earlier check configured is skipped with that reason, never failed. Every other device's door is judged as it reads.

The check needs no installed personality, since it reads the description the door serves. Each commit of the check follows §8. A door that reads INERT takes no commit, so the check skips its commit checks there. A commit whose count stood still stops the check on a `✗` `commit` line, since the device never took that commit.

The check prints a `✓` or `✗` line per check under the word of the cells it proves. A skipped check prints a `–` line with its reason. It ends on `ok` with exit 0, else it exits 1.

Every door passes the generic checks:

| Check | Word | Passes when |
|---|---|---|
| `identity` | required | The door answers in the layout of MAJOR 1: `MAP_ID` `0xC4` and a `RELEASE` of MAJOR 1, at any MINOR |
| `header` | required | `DOOR` reads 1 or 2, `STATE` one of the four, and the counts sit inside the capacity. `PERSONALITY_COUNT` reads 0 only at a driver door. The table names `CELLS`, `DESCRIPTION` and `DEVICE` |
| `regions` | required | No type is listed twice and no region overlaps another, the header or the map's end. Each base is a multiple of 256. `CELLS` holds 20 × `ROW_CAPACITY` bytes and `DESCRIPTION` 32768 |
| `description` | required | `DESC_SIZE` bytes read through the window decode into `PERSONALITY_COUNT` trailers, and `PARAM_COUNT` equals their rows |
| `window` | required | Each page of the description serves at its `DESC_PAGE`, the page past it reads 0, and `DESC_PAGE` reads 0 after a write of 0 |
| `rows` | required | Every row decodes, its owner bits name its trailer, and every `ROW_VALUES` record names a row of its trailer. No row reads `KIND` 3 or sets `FLAGS` bit 1 |
| `power_up` | required | The header and the cells match §9, or the device reads FAULT with an errno. An INERT driver door holds the counts, `RUN_MS`, `DESC_PAGE`, nothing staged and every `STEP` 0. Skipped at an NXS Pod door configured before the check |
| `zero_cells` | absent | Every cell the device serves no value in reads 0, the reserved header cells and `COMMIT` among them. A write to a reserved header cell changes nothing |
| `commit` | required | The door takes every commit of the check. Skipped at a door that reads INERT, with every commit check |
| `apply_<row>` | required | An in-range commit of each writable APPLY row ends READY, `APPLY_COUNT` one up, `LIVE` within one step |
| `clamp_<row>` | required or constant | `MAX` plus the larger of a step and two tolerances, committed on each unsigned range, reads back within one tolerance of `MAX` |
| `mixed_owner` | required | Rows of two personalities in one set end FAULT, `ERROR` 22, where the door serves two with APPLY rows |
| `read_only_row` | required | A commit of a read-only row ends FAULT, `ERROR` 22, where the door serves one |
| `enum_off_list` | required | An enum value past its list ends FAULT, `ERROR` 22, where the door serves a writable enum row |
| `unserved_row` | required | A commit of row `PARAM_COUNT` ends FAULT, `ERROR` 22, where `PARAM_COUNT` is below `ROW_CAPACITY` |
| `fault_cleared` | required | `COMMIT` 1 with nothing staged ends READY, `ERROR` 0 and `APPLY_COUNT` unchanged, after a refusal |
| `run_ms_painted` | required | A write of the `STAGED` cell of one APPLY range row paints `RUN_MS` above 0 |
| `discard` | required | That row staged, `COMMIT` 2, then `COMMIT` 1 ends READY with the row and `APPLY_COUNT` unchanged. `RUN_MS` reads 9 ms between them |
| `run_times` | required | Every RUN and GATE commit of the check that ended READY read `RUN_MS` above 0. The line names each kind's shortest, longest and last |
| `apply_time` | required | Every APPLY that wrote its `COMMIT` leaves BUSY within the `RUN_MS` the door painted for it, and that time is above 0 |
| `apply_staged` | required | Every APPLY finds the commit engine out of BUSY once the bound left that `RUN_MS` serves while BUSY has passed |
| `read_latch` | required | One read of the header, and one across its end, serve the bytes their cells read one at a time |
| `epoch` | required | `DESCRIPTOR_EPOCH` and the description the window serves read the same at the end of the check as at its start |

Each `clamp_<row>` commits the row's value from before back, as does each `apply_<row>` that moved it. The check leaves an NXS Pod's node id or decimation as it found it. A `power_up` at an NXS Pod's main door holds the counts, `RUN_MS`, `DESC_PAGE`, nothing staged and the enum ranges. Its rows keep what the device stored.

A door with another door of its `SERIAL` beside it, one address up or down, passes the beside checks:

| Check | Word | Passes when |
|---|---|---|
| `both_doors` | required | The other door serves the camera personality's rows at the same indices with the same `LIVE` cells. Skipped where either door serves none |
| `camera_door_filter` | absent | Where the other door is a driver door, it reads 0 in every header cell it serves no value in |

Each personality that serves a `STREAM` row passes the gate checks:

| Check | Word | Passes when |
|---|---|---|
| `mixed_kind` | required | One of its APPLY rows and its `STREAM` row in one set end FAULT, `ERROR` 22 |
| `mode_while_streaming` | required | After a GATE 1, a RUN of its `MODE` row at the value in effect ends FAULT, `ERROR` 22, where it serves one. A GATE 0 parks a gate the check opened |
| `stream_off` | required | A GATE 0 ends READY, the `STREAM` row's `LIVE` 0 |
| `stream_on_off` | required | A GATE 1 then a GATE 0 read the `STREAM` row's `LIVE` 1 then 0 |

A door whose trailer carries the camera family's `CAMERA_MAP` record passes the camera checks. A door serves one camera personality (§1), so one trailer carries the record:

| Check | Word | Passes when |
|---|---|---|
| `mode_table` | required | The record counts its modes, one row is the default and each has a law row. The mode row offers each mode's value |
| `run` | required | A GATE 0, then a RUN of the default row, ends READY |
| `ready` | required | `STATE` 1 and the mode row's `LIVE` the default row's value |
| `apply_<row>` | required | The exposure and the rate read back within one line time |
| `clamp_<row>` | required or constant | The rate is not clamped, its range a dependent one |
| `trigger` | required | Where a trigger row is served, a RUN of its default in standby ends READY with `RUN_MS` above 0 |
| `step_zero` | required | Under a trigger other than free run the rate row reads `STEP` 0 and its commit ends FAULT, `ERROR` 22. Free run gives the rate its step back |
| `mode_switch`, `mode_back` | required | Where the table holds more than one, a RUN in standby of another row, then of the row the camera ran before the check. Each ends READY with the mode row's `LIVE` its value |

The `--json` document is `map_check`. `door` is the address, `doors` the other doors found beside it, and `checks` holds `name`, `ok`, `detail`, `word` and `skipped` per check. A skipped check reads `ok` true, its reason in `detail`.

**The reference model.** The SDK's reference model of a device, `ScriptedMap` in `nxs/tests/scripted_map.py` of the source tree, serves a personality's records as this document requires. Its cells are the reference an implementation compares its own against.

## 14. Worked examples

### 14.1 An IMX900 head on an FPGA

The camera runs the SDK's cam personality `imx900`, a native head with nine rows and four modes, a trigger input and no NXS Pod. Its source is `sdk/cam_personalities/imx900`, and its rows decode from its `PARAMS` record:

| i | `NAME` | `ID` | `TYPE` | `KIND` | `UNIT` | `VALUES` | `DEFAULT` |
|---|---|---|---|---|---|---|---|
| 0 | `exposure` | `0x0101` | range | APPLY | `us` | 5 to 137824122 by 1 | 4215 |
| 1 | `fps` | `0x0102` | range | APPLY | `mfps` | 7 to 215843 by 1 | 215843 |
| 2 | `gain` | `0x0103` | range | APPLY | `mdB` | 0 to 48000 by 100 | 0 |
| 3 | `trigger` | `0x0107` | enum | RUN | | 0, 1 | 0 |
| 4 | `stream` | `0x0001` | enum | GATE | | 0, 1 | 0 |
| 5 | `mode` | `0x0002` | enum | RUN | | 0, 1, 2, 3 | 0 |
| 6 | `line_time` | `0x0108` | range | RUN | `ns` | 4902 to 882626 by 1 | 4902 |
| 7 | `part` | `0x010C` | enum, read-only | APPLY | | 0, 1, 2 | 0 |
| 8 | `trigger_offset` | `0x010F` | range, read-only | APPLY | `ns` | 0 to 24715078 by 1 | 138806 |

The mode table, from the `CAMERA_MAP` record, decoded:

| `MODE_VALUE` | Geometry | Lanes, rate | `FPS_MAX_MILLI` | `FLAGS` | `PIXEL_PHASE` |
|---|---|---|---|---|---|
| 0 | 1032 × 776, 10 bits, RAW10 | 4 at 2376 Mbps | 215843 | default, takes the trigger | GBRG |
| 1 | 1920 × 1080, 10 bits, RAW10 | 4 at 2376 Mbps | 160488 | takes the trigger | RGGB |
| 2 | 2064 × 1552, 12 bits, RAW12 | 4 at 2376 Mbps | 72067 | takes the trigger | RGGB |
| 3 | 2064 × 1552, 10 bits, RAW10 | 4 at 2376 Mbps | 117028 | takes the trigger | RGGB |

The maker chooses a capacity of 256 rows and three regions. The device serves this header at power-on, bitstream 2.0.1, the description 2828 bytes:

```
0x0000  c4 02 01 00 02 00 00 00 00 00 00 00 00 00 00 00
0x0010  09 00 09 00 00 01 01 03 03 00 00 00 00 00 00 01
0x0020  00 00 00 00 00 00 01 04 00 00 0c 0b 00 00 00 00
0x0030  00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00
…
0x0080  01 01 00 10 00 14 00 00 02 00 00 80 00 80 00 00
0x0090  05 00 00 60 00 04 00 00 00 00 00 00 00 00 00 00
```

`DOOR` 2, since a host kernel driver owns the door. `STATE` 1, `RUN_MS` 9, nothing staged. `PARAM_COUNT` 9 and `ROW_CAPACITY` 256 at `0x0012` and `0x0014`, one personality, three regions, `MODULE_KIND` 3, the FIXED class.

`RELEASE` `01 04 00 00`, `DESC_SIZE` `0c 0b 00 00`, `DESC_PAGE` 0. The table at `0x0080` lists `CELLS` at `0x1000` of 5120 bytes, `DESCRIPTION` at `0x8000` of 32768 bytes and `DEVICE` at `0x6000` of 1024 bytes. Only `CELLS` takes writes, its `STAGED` array.

The ROM carries every byte of this dump but the state, the version and the serial. The device paints the mode, the stream state and its part in the rows' `LIVE` cells.

The cells of mode 0 at power-on, with the line t 4902 ns and the shortest frame of 945 lines:

| i | Row | `LIVE` | `MIN` | `MAX` | `STEP` |
|---|---|---|---|---|---|
| 0 | exposure | 4215 | 5 | 4215 | 1 |
| 1 | fps | 215843 | 12 | 215843 | 1 |
| 2 | gain | 0 | 0 | 48000 | 100 |
| 3 | trigger | 0 | 0 | 1 | 1 |
| 4 | stream | 0 | 0 | 1 | 1 |
| 5 | mode | 0 | 0 | 3 | 1 |
| 6 | line\_time | 4902 | 4902 | 882626 | 1 |
| 7 | part | 1 | 0 | 2 | 1 |
| 8 | trigger\_offset | 138806 | 138806 | 138806 | 1 |

The part row reads 1, the colour part the device knows of its own sensor. The trigger offset row reads what the head adds to a trigger pulse in mode 0: 28 lines of 4902 ns plus 1550 ns. A run paints its `MIN` and `MAX` with the same value. The exposure's `MIN` and `MAX` follow §7 from the record's floor of 1 line and margin of 85 lines. The default of 4215 µs is that `MAX`, which applies as 860 lines, so `LIVE` reads 4215. The device paints the cells, and the host reads them.

**A commit.** Exposure 20000 µs in row 0 and gain 1200 mdB in row 2. `STAGED` is at `0x1000 + 16 × 256`, `0x2000`, so row 0 is at `0x2000` and row 2 at `0x2008`. A staging write marks every row whose cell it covers, so the host writes the two rows in two transactions:

```
2000  204E0000
2008  B0040000
```

At each stop the device paints `RUN_MS`, its longest APPLY run plus its lateness, at least 8 ms: the record's 3 ms bound plus 5. The host reads `RUN_MS`, writes `0030 01`, keeps the bus silent that long, and reads `STATE` once. The commit stages no rate, so the exposure clamps under the frame in effect less the margin (§7.1). The device ends READY with exposure `LIVE` 4215 and gain `LIVE` 1200, `APPLY_COUNT` one up.

**A discard.** The host stages row 2, then its next transaction is cut. It writes `0030 02`. `RUN_MS` reads 9, nothing is marked, and its next commit carries only what it stages afresh.

**A mode run.** The host writes `2014 02000000`, row 5 at value 2, reads `RUN_MS`, the mode run's time, writes `0030 01` and waits it out. The mode row's `LIVE` reads 2, and every range of the personality is repainted for 2064 × 1552 at 12 bits. The stream row's `LIVE` reads 0 as before the run, and a GATE 1 starts the frames.

### 14.2 A compound device: a camera and an IMU on one door

A maker's device carries an IMX900 head and an IMU. Its main door, `DOOR` 1, serves two personalities and its own trailer, the camera first. The description is three trailers: the camera's, the one above, then the IMU's, then the device's own.

The IMU's trailer holds an `IDENTITY`, a `PARAMS` of four rows and an `OUTPUTS` of seven fields. The rows are the sample rate, id `SAMPLE_RATE_HZ`, the accelerometer range, the gyroscope range and the filter. The fields are the three accelerations, the three rates and the temperature.

The device's own trailer comes last with an `IDENTITY` naming the device, a `PARAMS` record of no rows and a `PORTS` record of its connectors.

`PERSONALITY_COUNT` reads 3 and `PARAM_COUNT` 12. The camera's rows are 0 to 7, the IMU's 8 to 11 with owner bits 1. The device lists a fourth region, `SAMPLES`, and serves the IMU's samples there. A host commits the IMU's range row and the camera's gain in two commits, never in one set. The IMU serves no `STREAM` row, so its RUN is judged without the camera's stream: a sample rate run lands while the camera streams. `OUTPUT_COUNT` 7 and the sample's bytes in `SAMPLE_SIZE` read in the header.

### 14.3 An NXS Pod's two doors

An NXS Pod runs an IMX900 camera personality from its `CAMERA` socket and an IMU Click personality from its `CLICK` socket. Its NXS Pod door serves three trailers, `PERSONALITY_COUNT` 3, `DOOR` 1, with the five regions. They are the camera's 8 rows, the IMU's 4 and the NXS Pod's own 13. `PARAM_COUNT` reads 25. The IMU's rows 8 to 11 carry owner bits 1, and the NXS Pod's rows 12 to 24 carry owner bits 2. The NXS Pod's own trailer also carries its ports, its `upload` and `firmware` programs and its `alive` value.

Its camera door, a driver door, serves the camera's trailer alone, `PERSONALITY_COUNT` 1, `DOOR` 2, with `CELLS`, `DESCRIPTION` and `DEVICE`. It reads 0 in the NXS Pod's header cells.

A host that loads another Click image runs it transient until a `SAVE`. The image the `CLICK` socket holds then does not run and serves no trailer at either door. Its `STORE_DIRECTORY` entry 1 reads HELD, and that entry is where a host finds it.

Rows 0 to 7 are the camera's at both doors. The host's camera driver and the port's owner commit the same row by the same index through their own door. The two doors share one commit engine. `STATE`, `ERROR`, the counts and the staged set are one, so a commit in flight at one door reads BUSY at the other. A `COMMIT` 1 at either door takes every marked row, whoever staged it.

The host's half is one committer for the two doors. A host's commits at an NXS Pod run one at a time, whichever door and whichever program asks. Where a kernel driver serves the camera door, that driver runs every commit at both doors, its own and each one a program asks for. It holds the I²C adapter's lock from a commit's first read to its last. Two owners' rows then never meet in one staged set, and no host read lands inside a run.
