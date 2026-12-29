---
title: NXS host interface specification
sidebar:
  order: 5
slug: v1.4.0/reference/nxs-host-interface
---

Applies to: NXS v1.4 · release 1.4, `RELEASE` bytes `01 04 00 00`, §2 · image format 1.4, §10.1. The tool names the firmware it requires (§2)

| Document set | |
|---|---|
| [Device Reference](../nxs-device-reference/) | interfaces, performance and limits, shipped personalities, versioning |
| **Interface Description** (this document) | transports, register map, commands, procedures |
| [Integration & Operation Manual](../nxs-integration-manual/) | design-in, host setup, workflows |
| [Click Personality Reference](../nxs-click-personalities/) | authoring personalities for unsupported sensors |
| [Cam Personality Reference](../nxs-cam-personalities/) | describing camera chains for the camera ports |
| [MCP Tool Reference](../nxs-mcp/) | operating and configuring through an AI agent |
| [FAQ](https://aliensense.github.io/nxs-docs/hardware/faq/) | frequently asked questions |
| [NXS Device Interface](../nxs-device-interface/) | what a device serves at its doors, and how a host drives it |
| [Glossary](../nxs-glossary/) | one word for each thing |
| [Technical Specifications](../nxs-specifications/) | capability summary tables |

This document is the contract between an NXS device and any host that drives it. It specifies the two host-facing transports, the I²C register map, the command set, the firmware-update procedures, and the personality lifecycle. It ships with the product, and firmware and host tools conform to it.

***

## 1. Device model

The NXS Pod is a sensor co-processor. It runs click personalities as bytecode in an on-device virtual machine. A personality is compiled on the host and uploaded as an NXS image (bytecode and capability descriptors). The VM executes it: it probes the sensor, configures it, and produces fixed-size samples. The host reads samples, sets parameters, manages a persistent personality store, and updates the firmware. It does so over either transport, with identical semantics.

| Interface | Role | Parameters |
|---|---|---|
| I²C | I²C target, one map at two doors | 7-bit addresses `0x30`, the NXS Pod door, and `0x31`, the camera door (§4). Standard-mode and Fast-mode (≤ 400 kHz), the clock driven by the master |
| UART | Cyphal/serial host link | 460800 baud, 8N1, no flow control (§8) |

Both transports converge on the same internals. Anything written below for one transport about device behaviour (states, store, DFU model) holds for the other. An NXS Camera serves the camera door's cells and its own description over I²C at one door. It serves no NXS Pod door on either transport (§6.12).

### 1.1 Capability matrix

The management surface is transport-symmetric: every configure, observe, and provision operation works over any single link. Swapping the transport is therefore invisible above the SDK's transport layer. The table is normative. Each row names the mechanism per transport, and the exceptions below it are the complete list of wire-inherent differences.

| Surface | I²C | Cyphal (serial / CAN-FD) |
|---|---|---|
| Presence and identity (probe, serial, firmware version) | `MAP_ID`, `SERIAL`, `FW_VERSION_*` cells | `GetInfo` |
| Personality upload / run / stop / store | `UPLOAD_SIZE`, `UPLOAD_CHUNK`, `CMD` and the `stream` row | file pull + `ExecuteCommand` |
| Stored-image peek | `STORE_DIRECTORY` and `STORE_CRC` | `GetDriverInfo(socket)` |
| Parameters (descriptors, get, set) | the rows, the cells and a commit (§6.4) | `GetParamInfo` + `register.Access` |
| Output descriptors | the `OUTPUTS` records of the description | `GetOutputInfo` |
| Device-wide decimation | the `decimation` row | `aliensense.nxs.decimation` |
| Per-subject decimation parameters | the `decim.<subject>` parameters | `aliensense.nxs.decimation.<subject>` |
| Commissioning (node-ID) | the `can_node_id` row + `Cmd::STORE_PERSIST` | `uavcan.node.id` register + Save |
| Subject-IDs | none: Cyphal registers alone | `uavcan.pub.*.id` registers + Save |
| CAN bit timing | the `can_bitrate` and `can_data_rate` rows + `Cmd::STORE_PERSIST` | `uavcan.can.bitrate` + Save |
| CAN termination | the `can_term` row | `aliensense.nxs.can_term` |
| Sample FIFO depth | the `fifo_depth` row (§6.3) | `aliensense.nxs.sample_fifo.depth` |
| Time discipline (push and state) | `TIME_SYNC` (§6.8) | `aliensense.nxs.time_sync` |
| Firmware update | `DFU_CHUNK` and the DFU commands (§7) | file pull (§7) |
| Model update | the `FILE` cells and the model commands on `DFU_CHUNK` (§6.14) | — |
| Recovery trigger | `Cmd::ENTER_RECOVERY` | `ExecuteCommand ENTER_RECOVERY` |
| Identify (LED lit) | `Cmd::IDENTIFY` | `ExecuteCommand IDENTIFY` |
| Samples | drain the sample FIFO through `SAMPLE_BURST`, or poll `SAMPLE_RECORD` (§6.3) | subscribe to the sample and SI subjects |
| Diagnostics (log stream) | — | subscribe to `uavcan.diagnostic.Record` (8184) |

The transport-inherent exceptions, the complete list. A model update runs over I²C alone (§6.14). SI pub/sub delivery exists only on Cyphal: I²C polls, and the per-subject parameters configure the Cyphal egress from any link. The subject-IDs name Cyphal subjects, so they are Cyphal registers alone, set over a Cyphal transport (§6.7). The diagnostic log stream is likewise Cyphal-only, since an asynchronous push has no I²C equivalent.

A refused commit reports in `STATE` and `ERROR` on I²C (§6.4). Cyphal's `register.Access` echoes the accepted value. On a VM fault, Cyphal's `Status.last_error_code` falls back to a sticky error kind when the VM byte is 0, and I²C has no counterpart (§13).

A `uavcan.node.id` read is per-link (§8.2.8). The DFU mechanism and speed differ: the host paces 128-byte chunks on I²C, and the device pulls the image on Cyphal. Both serve a field's scale and offset as float64, I²C in the `OUTPUTS` rows (§6.6). Recovery can be triggered from either transport. MCUboot itself speaks only mcumgr over the host UART, so completing a recovery upload always needs that UART. An I²C-only integration can put an NXS Pod into recovery and cannot get it out again.

## 2. Interface version

The cell `RELEASE` (`0x0026`, read-only, four bytes) names the release the device runs. Its bytes are MAJOR, MINOR and PATCH one byte each in address order, then 0. This document describes release 1.4, the bytes `01 04 00 00` at 1.4.0.

The release is the one version of the product. Within a MAJOR the header's cells, the region types and the record types only grow into reserved space. A new cell in a reserved span or a new region or record type rides a MINOR. So does a new parameter id, trigger code, command or key of a `--json` document (§9.2). A layout move, or a change that gives an existing cell a new meaning, moves the MAJOR.

A host reads a device of its own MAJOR at any MINOR. It ignores the cells, ids, record types and keys it does not know, and drives what it knows. It refuses another MAJOR, naming both releases. A kernel driver reads `RELEASE` at probe, and the tool does the same. A device built against 1.3 therefore serves every later 1.x host, and a 1.3 host reads every later 1.x device. The bytes at `0x0006` and `0x0019` are reserved and read 0.

The camera driver keeps the camera of an NXS Pod of an earlier MAJOR. It reads that door again after the tool updated the NXS Pod.

The first interface is release 1.0, the factory image, with its 8-bit register map. An NXS Pod of the first interface serves no `RELEASE`. It answers 1 at `0x19` through a 1-byte pointer, and the tool tells it apart by that answer. Its firmware version 1.0 stands in as its release. `nxs compose` and each start of its camera port upgrade such an NXS Pod in the field (§7.3). Of its programs, `firmware`, `bootloader`, `reboot` and `confirm` alone reach it.

Releases 1.1 and 1.2 are earlier interfaces too, and `nxs compose` upgrades their NXS Pods in the field. An NXS Pod of release 1.2 answers 2 at `0x19` through a 1-byte pointer. Its NXS Pod door answers `0xAB` and 1 at `0x00`, and its kind at `0x18`. Its camera door, one address above, answers `0xC4` at `0x00`. It serves no `RELEASE`, and its firmware version stands in as its release.

A tool of the first interface reads `0x19` through its 1-byte pointer too. It reads 0 there on this map and refuses with a sentence.

Independently of the contract, the `nxs` tool names the firmware it requires. `nxs describe` and the programs `firmware`, `bootloader`, `reboot` and `confirm` reach a device whose build identity (§6.10) is older than that firmware. Every other program and `set` refuse it, and the refusal prints the update command. A host therefore never drives a device with programs it lacks.

The tool reads an NXS Pod of a later release, and does not flash it down where no camera port reaches it. An NXS Pod behind a camera port gets the declared build at each start of the port, over a later one too. So a rig that moves between hosts on two releases takes a push at each move.

The firmware the tool requires is an NXS Pod's, and the 1.4 tool updates the firmware of NXS Pods alone. It refuses a firmware push to an NXS Module in one line (§7.1).

***

## 3. I²C transport

### 3.1 Transactions

A register pointer is two bytes, the address high byte first. Multi-byte cells are little-endian. The device's side of each transaction is in the [NXS Device Interface §2](../nxs-device-interface/).

* **Write**: `[address high] [address low] [data …]` in one transaction. The pointer auto-increments on each byte, so one write fills a contiguous span of cells. A write carries at most 256 data bytes, 64 staged cells. A write that carries no data moves the pointer alone.
* **Read**: write the pointer, then read N bytes under a repeated start. The pointer auto-increments on each byte read, so a block read returns a contiguous span.

A transaction that writes one pointer byte addresses `0x00NN`. A tool of the first interface therefore reads the identity at `0x0000` and the byte at `0x0019` with its own transactions, and refuses cleanly (§2).

A read of a region that serves a cursor, the sample burst (§6.3), writes the cursor after the pointer in the transaction that then reads. A region of chunk cells, an upload or a firmware image (§6.1, §7.3), takes the chunk's cursor and its bytes in one write. `DESC_PAGE` is the one cell that moves what a later read serves. A host holds the bus lock from its write of `DESC_PAGE` through the read of that page (§4.5). Two hosts, a kernel driver and the tool, therefore never disturb each other.

An NXS Pod masters its own buses between the host's transfers, and the host sends nothing while an NXS Pod runs a commit (§6.4). An NXS Pod that stops serving a read mid-way answers the rest of it with `0xFF` bytes and no error. A host therefore checks what a multi-byte read says before it uses it (§6.3, §6.4). The host sends nothing inside a commit window, so a NAK is a silent address or a fault (§6.4).

### 3.2 Write semantics

A write lands at the transaction's stop. The device takes a command, a commit, a chunk and a record write after the stop, so a transaction ACK means *accepted*, not *applied*. Completion is observed through the status cell each procedure names. That is `CMD_ERROR` and `CMD_COUNT` for a command, `STATE` for a commit, `DFU_ACK` for a firmware chunk and `RUNNER_STATE` for a personality load.

The device queues such writes 8 deep. A host that paces on the named status cell cannot overflow it. A write dropped at a full queue is counted (§13). A dropped command, announce or model write sets `CMD_ERROR` to `EAGAIN`, so the poll fails at once instead of timing out. No earlier command's result lands over it (§5).

### 3.3 Read consistency

A read whose first byte lies below `0x0100` latches the header, `MAP_LATCH_SIZE` bytes, at that byte. Every header byte in that read serves from the snapshot. One read of the header therefore holds `STATE`, `DESCRIPTOR_EPOCH`, the counts and `RUN_MS` of one instant. Every region outside the header serves in place.

* **Pacing cells are one byte wide** (`STATE`, `CMD_ERROR`, `CMD_COUNT`, `DFU_ACK`, `RUNNER_STATE`, `STATUS`, …). A one-byte read is served in a single transaction and cannot tear.
* **The description is static between two moves of `DESCRIPTOR_EPOCH`.** A host brackets its read of it on the epoch (§6.6).
* **The cells serve live.** A host reads `LIVE` after its commit's `STATE` read, and the ranges after a commit that moves them (§6.4).
* **The sample record is latched per transaction.** The device snapshots the whole record when a read transaction first touches `SAMPLE_RECORD`, and serves every byte, across chunked continuations, from that snapshot (§6.3).
* **A sample burst is latched per transaction.** A read that follows a cursor written after the `SAMPLE_BURST` pointer is built whole at its first byte and served from that copy (§6.3).
* **The records of the `DEVICE` region** serve live. The calibration record, which a host writes and reads back, is bracketed on its counter (§6.9).

***

## 4. Register map

Every door of every device serves one map, `0x0000` to `0xFFFF`. A host hard-codes the header alone, `0x0000` to `0x00FF` (§4.1). The header's region table names every other region the door serves by type, base and size (§4.3). The host addresses each region through its entry. The machine-readable source of the layout is `constants/nxs_map.yaml`. The [NXS Device Interface](../nxs-device-interface/) states each rule a device must satisfy at a door, with worked examples.

An NXS Pod serves the map at two doors on one peripheral. The NXS Pod door at `0x30` serves every region, the rows of every personality the NXS Pod runs and the NXS Pod's own. The camera door at `0x31` serves the header, the region table, the cells of the camera personality's rows, that personality's description and the serial. Every other cell reads 0 there and ignores writes. An NXS Camera serves one door at `0x31`, the camera door's subset (§6.12). An NXS Module serves the whole map at its NXS Pod door (§6.13).

A kernel driver that knows no sensor reads the description at probe. It builds one control from each row of the camera personality and asks for changes in the row's unit. The device converts each request to its sensor's registers with the law it holds. An NXS Pod converts through its cam personality's programs under the sensor's group hold, an NXS Camera in its own logic.

Reserved cells, and every address no region names, read 0 and ignore writes (§4.7). Access: RO = read-only, RW = read/write, WO = a write acts and the cell reads 0.

### 4.1 The header

`0x0000` to `0x00FF`. A read that starts below `0x0100` serves it from one snapshot (§3.3). The camera door and an NXS Camera read 0 in the NXS Pod's cells. Those are `OUTPUT_COUNT` to `SAMPLE_COUNT`, `VM_STATE`, `RUNNER_STATE`, `CLICK_ADDR` to `CALIBRATION_EPOCH` and the command block.

| Address | Cell | Access | Bytes | Meaning |
|---|---|---|---|---|
| `0x0000` | `MAP_ID` | RO | 1 | `0xC4` at every door of every device |
| `0x0001` | `DOOR` | RO | 1 | `1` the device's main door, the NXS Pod door. `2` a driver door one host kernel driver owns, the camera door and an NXS Camera's door |
| `0x0002` | `STATE` | RO | 1 | `0` INERT, `1` READY, `2` BUSY, `3` FAULT: the state of the commit engine both doors share (§6.4) |
| `0x0003` | `ERROR` | RO | 1 | Positive errno of the commit that last ended FAULT, `0` otherwise. The next accepted `COMMIT` clears it |
| `0x0004` | `FW_VERSION_MAJOR` | RO | 1 | The running firmware's major version, an NXS Camera's bitstream version |
| `0x0005` | `FW_VERSION_MINOR` | RO | 1 | |
| `0x0006` | reserved | RO | 1 | Reads 0 |
| `0x0007` | reserved | RO | 3 | Reads 0. A host reads the mode and the stream state in the `LIVE` cells of the `MODE` and `STREAM` rows. A camera's mode count is in its `CAMERA_MAP` record |
| `0x000A` | `APPLY_COUNT` | RO | 1 | Wrapping count of commits that ended READY with a row applied, at either door |
| `0x000B` | `FAULT_COUNT` | RO | 1 | Wrapping count of commits that ended FAULT |
| `0x000C` | `OUTPUT_COUNT` | RO | 1 | Fields of the running loop's sample, its `OUTPUTS` rows, 16 at most, `0` without a loop |
| `0x000D` | `SAMPLE_SIZE` | RO | 1 | Bytes of one sample record's data, 110 at most, `0` while no sampling personality runs |
| `0x000E` | `SAMPLE_COUNT` | RO | 2 | Wrapping count of samples the running personality produced |
| `0x0010` | `RUN_MS` | RO | 2 | The time in milliseconds the commit of the staged rows takes, from the `COMMIT` byte to READY, the device's lateness included. Painted at the stop of every transaction that wrote a `STAGED` cell, `9`, the empty set's, with nothing staged. While `STATE` reads BUSY it reads the milliseconds left of the run in flight (§6.4) |
| `0x0012` | `PARAM_COUNT` | RO | 2 | Rows this door serves. The camera door counts the camera personality's rows, the NXS Pod door every running personality's and the NXS Pod's own |
| `0x0014` | `ROW_CAPACITY` | RO | 2 | Rows the `CELLS` region holds, 1 to `ROW_CAPACITY_MAX`. `POD_ROW_CAPACITY` at both doors of an NXS Pod |
| `0x0016` | `PERSONALITY_COUNT` | RO | 1 | Personalities this door serves, the trailers of its description: 1 at a driver door, 0 while no personality runs there. At an NXS Pod door the personalities it runs and the NXS Pod's own trailer (§4.5) |
| `0x0017` | `REGION_COUNT` | RO | 1 | Entries of the region table, 3 to `REGION_TABLE_MAX` (§4.3) |
| `0x0018` | `MODULE_KIND` | RO | 1 | The device's class code, which a host prints: `1` POD, an NXS Pod, `3` FIXED, an NXS Camera, `4` MODULE, an NXS Module. `2` is retired. A host describes a door by its description and reads a code it does not know as a device's own class |
| `0x0019` | reserved | RO | 1 | Reads 0. An NXS Pod of the first interface answers 1 here through a 1-byte pointer (§2) |
| `0x001A` | `VM_STATE` | RO | 1 | `0` IDLE, `1` RUNNING, `2` ERROR, of the main VM |
| `0x001B` | `RUNNER_STATE` | RO | 1 | `0` NO\_DRIVER, `1` LOADING, `2` PROBING, `3` MEASURING, `5` PROBE\_FAILED (§6.2) |
| `0x001C` | `STORE_COUNT` | RO | 1 | Retired: reads 0 at every door, and the address stays reserved. `STORE_DIRECTORY` says what each socket holds (§6.5) |
| `0x001D` | `ACTIVE_SLOT` | RO | 1 | Retired: reads 0 at every door, and the address stays reserved. A socket whose image runs reads RUNNING in `STORE_DIRECTORY` (§6.5) |
| `0x001E` | `DESCRIPTOR_EPOCH` | RO | 1 | Wrapping count of changes of the description the door serves: `0` until the first load, then +1 at every change. The camera door's moves with the cam personality alone (§6.6) |
| `0x001F` | `FW_VERSION_PATCH` | RO | 1 | The third part of the firmware or bitstream version |
| `0x0020` | `CLICK_ADDR` | RO | 1 | The latched mikroBUS I²C address of the running sampling personality, `0` while none runs on I²C. After a probe no address acknowledged it reads the first address the personality declares |
| `0x0021` | `VM_ERROR` | RO | 1 | The main VM's error byte: `0` while healthy, else the code the faulting personality raised (§13) |
| `0x0022` | `PROBE_RETRIES` | RO | 1 | Probe attempts that failed since the sampling personality last started, wrapping past 255 to 0. Reads 0 once it measures (§6.2) |
| `0x0023` | `STATUS` | RO | 1 | Bit 0 `SAMPLE_READY`, bit 1 `ERROR`, bit 2 `STEADY` on an NXS Module (§6.13), bit 7 `RUNNING`, one byte for a cheap poll |
| `0x0024` | `CALIBRATION_EPOCH` | RO | 1 | The calibration record's change counter, +1 on every apply, the bracket of a `CALIBRATION` read (§6.9) |
| `0x0025` | reserved | RO | 1 | Reads 0. The part of a camera's sensor is its personality's read-only `PART` row (§6.11) |
| `0x0026` | `RELEASE` | RO | 4 | The release the device runs: MAJOR, MINOR and PATCH one byte each in address order, then 0. `01 04 00 00` is release 1.4.0 (§2) |
| `0x002A` | `DESC_SIZE` | RO | 4 | u32: bytes of the description, every trailer this door serves (§4.5) |
| `0x002E` | `DESC_PAGE` | RW | 2 | u16: the `DESC_PAGE_SIZE` page the `DESCRIPTION` window serves, `0` at power-on (§4.5) |
| `0x0030` | `COMMIT` | WO | 1 | `1` applies the staged set, `2` discards it. Accepted in READY or FAULT (§6.4) |
| `0x0031` | `PROBE` | RO | 1 | The verdict of the last probe of the door's personality: `0` UNKNOWN, `1` SILENT, `2` MISMATCH, `3` ANSWERS, `4` CONSISTENT, `5` IDENTIFIED. The NXS Pod door serves the sampling personality's, the camera door the camera personality's (§10.1) |
| `0x0040` | the command block | mixed | 11 | An NXS Pod's commands and sessions (§4.2) |
| `0x0080` | `REGION_TABLE` | RO | 128 | `REGION_COUNT` entries of `REGION_ENTRY_SIZE` bytes (§4.3) |

### 4.2 The command block

`0x0040` to `0x004A`. A command and its argument are one write of `CMD_ARG` and `CMD` (§5). The block reads 0 on a door without a `STORE` region.

| Address | Cell | Access | Bytes | Meaning |
|---|---|---|---|---|
| `0x0040` | `CMD_ARG` | RW | 1 | The argument of the next `CMD`: a `StoreSocket` for `DELETE` and `ACTIVATE`, a FILE socket or `0` for `FILE_BEGIN`, else `0` (§6.5, §6.14). `RUN_PROGRAM` takes a socket bit and a program's row (§6.13) |
| `0x0041` | `CMD` | WO | 1 | The command opcode (§5), taken at the transaction's stop. Bit 7 is the optional doorbell |
| `0x0042` | `CMD_ERROR` | RO | 1 | Result of the last command: `0`, a positive errno (§13), or `0xFF` while it runs |
| `0x0043` | `CMD_COUNT` | RO | 1 | Wrapping count of commands taken, so a host tells its command's result from the previous one's |
| `0x0044` | `UPLOAD_SIZE` | RW | 2 | The size of the image an upload session delivers. Writing it opens the session, `LOAD` closes it (§6.1) |
| `0x0046` | `DFU_PHASE` | RO | 1 | `0` IDLE, `1` ERASING, `2` READY, `3` WRITING, `4` FINISHING, `5` ERROR, of a firmware update or a file session (§7.3, §6.14) |
| `0x0047` | `DFU_ACK` | RO | 1 | Wrapping count of firmware and model chunks taken |
| `0x0048` | `PROC_STATE` | RO | 1 | `0` IDLE, `1` WAITING for the condition the procedure runs under, `2` RUNNING to its end, `3` COLLECTING until a host stops it (§6.9) |
| `0x0049` | `PROC_DETAIL` | RO | 1 | The procedure's progress on the scale its personality names: the percent averaged, or the rotation coverage of 14 |
| `0x004A` | `SESSION` | RO | 1 | `0` none, `1` an upload, `2` a firmware update, `3` a procedure, `4` a file session: what the device holds (§7.5) |

### 4.3 The region table

`REGION_TABLE` at `0x0080` holds `REGION_COUNT` entries of 8 bytes. A host reads it once with the header and addresses every region by its base.

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `TYPE` | 1 | The region's type, below. `0` is an unused entry |
| 1 | `FLAGS` | 1 | Bit 0: the region takes writes. On a `DEVICE` entry bits 1 to 4 list its sub-regions (§4.6). The other bits read 0 |
| 2 | `BASE` | 2 | The region's first address, a multiple of 256 |
| 4 | `SIZE` | 2 | The region's bytes |
| 6 | reserved | 2 | `0` |

| `TYPE` | Region | Served at | Holds |
|---|---|---|---|
| 1 | `CELLS` | every door | The live cells of every row this door serves (§4.4) |
| 2 | `DESCRIPTION` | every door | The window onto the description (§4.5) |
| 3 | `SAMPLES` | a door with a loop | The latest sample and the sample queue (§6.3) |
| 4 | `STORE` | the NXS Pod door | The store directory, the upload and firmware chunks and the model (§6.5) |
| 5 | `DEVICE` | every door | The serial, and on the NXS Pod door the build, the time sync, the calibration, the fault counters and the Context (§4.6) |
| 6 | `OUTPUTS` | a main door that describes the device's outputs | The output rows and the generation they belong to (§6.16) |

A door lists each type at most once, `CELLS`, `DESCRIPTION` and `DEVICE` always. The NXS Pod door lists the first five, the camera door the three it always lists and no other. An NXS Pod describes no output of its own and lists no `OUTPUTS` region, and a host that finds none reads no output rows. Regions do not overlap one another or the header. A region's cells past what the door serves read 0, and a write there changes nothing. The order of the entries is the device's.

NXS devices place their regions at the bases below. A host still reads every base from the table, since a maker's device places its own anywhere above `0x00FF`.

| Region | Base | Size |
|---|---|---|
| `CELLS` | `0x1000` | 20 × `ROW_CAPACITY` bytes, 1280 on an NXS Pod |
| `DEVICE` | `0x6000` | `0x0400` |
| `SAMPLES` | `0x6400` | `0x0200` |
| `STORE` | `0x6600` | `0x0800` |
| `OUTPUTS` | `0x7000` | `0x0400` |
| `DESCRIPTION` | `0x8000` | `0x8000` |

### 4.4 The cells

The `CELLS` region holds five consecutive arrays of `ROW_CAPACITY` u32 cells, C the capacity. Cell i of each array belongs to row i, at the array's offset plus 4i. An NXS Pod's arrays sit at the addresses of its 64-row capacity.

| Array | Offset | An NXS Pod's address | Access | Cell i |
|---|---|---|---|---|
| `LIVE` | 0 | `0x1000` | RO | The value of row i in effect, in the row's unit, a signed row in two's complement. `0` while INERT |
| `MIN` | 4C | `0x1100` | RO | The lowest value row i takes in the mode and line time in effect, painted by the device. `0` for an enum row |
| `MAX` | 8C | `0x1200` | RO | The highest value row i takes in effect. The count less one for an enum row |
| `STEP` | 12C | `0x1300` | RO | The increment of row i in effect. `1` for an enum row, `0` while the row takes no value |
| `STAGED` | 16C | `0x1400` | RW | The host's request for row i. A write marks row i as staged for the next `COMMIT` (§6.4) |

Cells at or past `PARAM_COUNT` read 0. A write of a `STAGED` cell there stores nothing, and the commit of its set ends FAULT with `EINVAL`. Rows are numbered across the description (§4.5), so cell i is the same row at both doors of an NXS Pod.

A `STEP` of 0 says the row takes no value in the state in effect, and a commit of it ends FAULT with `EINVAL`. It paints it on every row while the door reads INERT. A camera's rate row paints it under any trigger but free run, and its exposure row under the fast trigger.

### 4.5 The description and its records

The description is what a host reads once to learn a door: every personality's records, and the device's own ports, programs and values. `DESC_SIZE` gives its bytes. The `DESCRIPTION` window serves page `DESC_PAGE` of it, `DESC_PAGE_SIZE` bytes, 32 KB. A description under 32 KB reads at page 0 in one transaction. A larger one reads page by page under the bus lock: the host writes `DESC_PAGE`, reads the window, and repeats. The bracket on `DESCRIPTOR_EPOCH` is in §6.6.

The description is one trailer per personality the door serves, in the order `PERSONALITY_COUNT` counts them. A trailer is a count byte, then that many records of a type byte, a u16 length and the bytes (§10.1). A host reads the records below and skips every other type.

| Type | Record | Carried by | Holds |
|---|---|---|---|
| 6 | `IDENTITY` | every personality | The 64-byte record of what the block is (§10.1) |
| 13 | `PARAMS` | every personality | One 64-byte row per parameter, below |
| 24 | `ROW_VALUES` | a personality with an enum row whose values do not fit inline, below | The row's index in its trailer's `PARAMS` record as u16, its value count as u16, then the values as u32 in the device's order |
| 14 | `OUTPUTS` | a personality with a loop | One 64-byte row per sample field (§6.6) |
| 21 | `PRESENTATION` | every personality with rows | How the rows read (§10.1) |
| 15 | `PORTS` | a personality a graph connects, and the device's own trailer | The typed ports its block offers. A store socket's image binds the connector they name (§10.1) |
| 20 | `ENTRIES` | the device's own trailer, and a program a schedule runs | The programs an owner runs on the block (§10.1) |
| 23 | `VALUES` | the device's own trailer, and a block with output values | Its output values. A device's own trailer names a header cell of its door (§10.1) |
| 5 | `INSTANCE_CAL` | a personality that takes a calibration | The size and the layout of its calibration record and its procedures' names (§6.9) |
| 17 | `CAMERA_HEAD` | a camera personality | How the head answers on its bus, its default mode and its trigger flags (§10.1) |
| 12 | `CAMERA_MAP` | a camera personality | The camera law, one law row per mode, the mode table below, the three bounds and the part probe (§10.1) |

Rows are numbered from 0 across the trailers in record order. The first personality's `PARAMS` rows come first, and the second's follow. The personality a driver door serves comes first at the main door, so both doors agree on its rows' indices.

An NXS Pod door serves the personalities the NXS Pod runs. The camera personality's trailer comes first, then the running sampling personality's. The NXS Pod's own trailer comes last. Its `IDENTITY` record names the NXS Pod and its firmware version, and its `PARAMS` record holds the NXS Pod family's rows.

The NXS Pod's own `PORTS` record names the `ser` and `head` connectors, the `mikrobus` socket, the `can` and `serial` buses and the `alive` value. Its `ENTRIES` record names `upload` and `firmware`. Its `VALUES` record names `alive`, the door's `STATE`, and `probe`, the door's `PROBE`. `PERSONALITY_COUNT` and `PARAM_COUNT` count the trailers.

The camera door, a driver door, serves the camera trailer alone. With no camera personality running it serves `PERSONALITY_COUNT` 0 and reads INERT. A stored personality that does not run shows in `STORE_DIRECTORY` and `STORE_CRC` alone (§6.5).

An NXS Pod serves each running personality's trailer as its image carries it. The `OUTPUTS` rows are the exception, served with the scale in effect (§6.6). An NXS Camera serves a ROM that `nxs personality records --rom` emits (§6.12).

**The parameter row.** One row of the `PARAMS` record describes one parameter, and a camera's trigger row's values are each a trigger code of the camera family. Bits 5 to 7 of its `FLAGS` name the trailer that owns it, so an NXS Pod's own rows carry the last trailer's index.

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `NAME` | 16 | ASCII, 15 characters at most, NUL-padded: the parameter's name, what `nxs <node> set` takes and a custom control carries |
| 16 | `UNIT` | 6 | ASCII, NUL-padded: the unit of every value of the row. Fixed per id for a standard row, empty for an enum |
| 22 | `ID` | 2 | The parameter id, a family byte above an id within the family, the standard meaning the host maps to its control. `0` is a custom row the host offers by name |
| 24 | `TYPE` | 1 | Bit 0: `1` a range of min, max and step, `0` an enum. Bit 1: the values are signed. Bit 2: an enum's values are 32 bits wide. Bit 3: the enum's values are in a `ROW_VALUES` record |
| 25 | `KIND` | 1 | How a commit of this row runs: `0` APPLY, `1` RUN, `2` GATE. `3` is retired and refused (§6.4) |
| 26 | `FLAGS` | 1 | Bit 0: read-only, the device paints the row. Bit 1: reserved, `0`. Bit 2: the graph's owner sets the row from the rig's facts, and a driver offers it read-only. Bits 5 to 7: the index of the trailer that owns the row |
| 27 | `COUNT` | 1 | An enum row's inline value count, 16 at most, or 8 when its values are 32 bits wide. `0` with a `ROW_VALUES` record, `3` for a range row |
| 28 | `DEFAULT` | 4 | The value the row takes when the device configures its hardware |
| 32 | `VALUES` | 32 | An enum row: `COUNT` u16 values in the device's order, or u32 values when bit 2 of `TYPE` is set. A u16 value reads in the cells with its upper bytes 0, never sign-extended. A range row: min, max and step as u32, then `FRESH_MS` as a u16. The run values of its device-read minimum and maximum follow as a u8 each, the rest `0` |

An enum whose values do not fit inline sets bit 3 of `TYPE`. That is an enum of more than 16 values, or of 9 or more when one passes 16 bits. Its values are in a `ROW_VALUES` record of its own trailer, after `PARAMS`. The record names the row by its index in that trailer's `PARAMS` record, counted from 0. Its values are u32 whatever their width.

A personality's enum row on an NXS Pod holds 16 values at most, the cap of its VM's parameters. The NXS Pod's own `can_node_id` row carries 127 values (§6.7). An NXS Camera's ROM carries an enum of any count.

A read-only row may read the unread value `ROW_UNREAD`, `0x80000000`, before its first reading. An APPLY range row's `FRESH_MS`, 0 for none, is the window within which the host commits the row again while the gate is open. When it runs out the device parks its GATE row, whose `LIVE` reads 0, and the host restarts the hardware with a GATE 1 commit.

A range row's device-read bounds name the run values that hold the minimum and maximum its program read from the device. Each byte holds the run value's index plus one, and 0 names none. After a run the device paints the row's `MIN` and `MAX` from them, inside the row's span and the camera law ([NXS Device Interface §6](../nxs-device-interface/)). A commit clamps to the same cells.

The standard ids by family, the high byte of the id. A family owns its id space, and the kind and the unit stay bound to the id within its family. The generic family, `0`:

| Id | Meaning | Unit | Kind |
|---|---|---|---|
| `0x0000` | `CUSTOM`: the host offers the row by its name | the row's own | the row's own |
| `0x0001` | `STREAM`: `0` standby, `1` streaming or sampling. A personality that serves one has a gate, and every camera personality serves one | | GATE |
| `0x0002` | `MODE`: the mode in effect, a camera's `MODE_VALUE` of its mode table | | RUN |
| `0x0003` | `SAMPLE_RATE_HZ`, a sampling personality's rate | `Hz` | RUN |
| `0x0004` | `TEMPERATURE_DC`, signed, read-only, `ROW_UNREAD` before its first reading | `dC` | APPLY |
| `0x0005` | `MOUNT_ORIENTATION`, a sampling personality's row: the mount rotation of the sensor's frame, a rotation code `0` to `23` (§6.9) | | APPLY |
| `0x0006` | `ENABLE`: `0` parked in the safe state, `1` enabled | | GATE |
| `0x0007` | `STATE`, read-only: the personality's state codes, named in `PRESENTATION` | | APPLY |
| `0x0008` | `FAULT`, read-only: the device's fault codes, `0` for none, named in `PRESENTATION` | | APPLY |

The camera family, `1`:

| Id | Meaning | Unit | Kind |
|---|---|---|---|
| `0x0101` | `EXPOSURE_US` | `us` | APPLY |
| `0x0102` | `FRAME_RATE_MFPS`: the frame rate in thousandths of a frame per second | `mfps` | APPLY |
| `0x0103` | `GAIN_MDB` | `mdB` | APPLY |
| `0x0104` | `BLACK_LEVEL_DN`, at the mode's bit depth | `DN` | APPLY |
| `0x0105` | `FLIPS`: an enum of `0` to `3`, bit 0 mirrors left to right, bit 1 top to bottom | | APPLY |
| `0x0106` | `TEST_PATTERN`: the device's codes, `0` first for off | | APPLY |
| `0x0107` | `TRIGGER`: the device's trigger conversions by the camera family's trigger codes. `0` is free run. `1` is fast, where the pulse width is the exposure. `2` is sequential, one frame per pulse at the exposure row's value. `3` and up are the device's other conversions | | RUN |
| `0x0108` | `LINE_TIME_NS`: the line time the device runs its lines at, a pair's longest line. The graph's owner sets it, `FLAGS` bit 2 | `ns` | RUN |
| `0x0109` | `FOCUS_POSITION`, the focus in steps, reserved | `step` | APPLY |
| `0x010A` | `APERTURE`, the f-number times 100, reserved | `f*100` | APPLY |
| `0x010B` | `ZOOM`, the magnification times 100, reserved | `x*100` | APPLY |
| `0x010C` | `PART`, read-only: the part of the sensor on the head, `0` UNKNOWN, `1` COLOUR, `2` MONO (§6.11) | | APPLY |

The NXS Pod family, `2`, an NXS Pod's own rows:

| Id | Meaning | Unit | Kind |
|---|---|---|---|
| `0x0201` | `FIFO_DEPTH`: records the sample queue keeps before it overwrites the oldest, `0` for all it holds | `rec` | APPLY |
| `0x0202` | `DECIMATION`: `decimation`, the gate on the sample window and every subject, and one per Cyphal SI subject. Those are `decim.accel`, `decim.gyro`, `decim.mag`, `decim.temp`, `decim.press`, `decim.gnss` and `decim.scalar`. `0` off, `1` every sample, `N` every Nth | | APPLY |
| `0x0203` | `CAN_TERMINATION`: the CAN split termination, `0` off, `1` on | | APPLY |
| `0x0204` | `CAN_NODE_ID`: the NXS Pod's Cyphal node-ID, `0` to `125` static or `255` anonymous. `STORE_PERSIST` keeps it, and the next boot runs it (§6.7) | | APPLY |
| `0x0205` | `CAN_BITRATE`: the CAN arbitration rate, one of the profiles' nominal rates, judged with `CAN_DATA_BITRATE` as a pair at the commit. The next boot runs it (§6.7) | `bps` | APPLY |
| `0x0206` | `CAN_DATA_BITRATE`: the CAN data-phase rate, the nominal rate for Classic CAN and above it for CAN FD. The next boot runs it (§6.7) | `bps` | APPLY |

The actuator family, `3`, which no shipped personality serves yet:

| Id | Meaning | Unit | Kind |
|---|---|---|---|
| `0x0301` | `POSITION`, signed | `mrad` | APPLY |
| `0x0302` | `VELOCITY`, signed | `mrad/s` | APPLY |
| `0x0303` | `TORQUE`, signed | `mN*m` | APPLY |
| `0x0304` | `CURRENT`, signed | `mA` | APPLY |
| `0x0305` | `POSITION_MIN`, signed | `mrad` | APPLY |
| `0x0306` | `POSITION_MAX`, signed | `mrad` | APPLY |
| `0x0307` | `VELOCITY_LIMIT`, from 0 | `mrad/s` | APPLY |
| `0x0308` | `TORQUE_LIMIT`, from 0 | `mN*m` | APPLY |
| `0x0309` | `CURRENT_LIMIT`, from 0 | `mA` | APPLY |
| `0x030A` | `CONTROL_MODE`: `0` position, `1` velocity, `2` torque, `3` current | | RUN |
| `0x0311` to `0x0314` | `POSITION_MEASURED`, `VELOCITY_MEASURED`, `TORQUE_MEASURED`, `CURRENT_MEASURED`: read-only and signed, each its setpoint's id plus `0x10` | as the setpoint | APPLY |

A host reads the rows before its first commit, at probe or at the start of each session. A standard id names its control: a kernel driver maps the id to the control its framework knows and converts no NXS Pod. A driver may offer a custom row as a control with the row's name, type and values. A row the driver does not understand is left alone, and nothing else on the map changes meaning. A driver that meets an id of a family it does not know treats the row as custom. The NXS Pod family's rows are an NXS Pod's own, which the camera door does not serve.

The `PRESENTATION` record of the trailer a row comes from says how the row reads to a person (§10.1). It gives the row a display unit, a decimal exponent and a name per value where the values have names. The tool prints the camera's gain row, served in `mdB`, in dB from it. The device's own rows have no such record and read in their own unit.

**The mode table.** The `CAMERA_MAP` record carries one row of 16 bytes per mode, in the device's mode order. Its mode count, its law and the offset of the table are laid out in the [NXS Device Interface §6.1](../nxs-device-interface/).

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `WIDTH` | 2 | Pixels |
| 2 | `HEIGHT` | 2 | Lines |
| 4 | Reserved | 1 | `0`. The `DATA_TYPE` code states the depth |
| 5 | `LANES` | 1 | CSI-2 lanes the mode drives |
| 6 | `RATE_MBPS` | 2 | The lane rate |
| 8 | `DATA_TYPE` | 1 | The CSI-2 data type code of the pixel stream, as the packet header carries it: RAW10 `0x2B`, YUV422\_8 `0x1E` (`Csi2DataType`). The code states the bits of one sample, the mode's depth, and of one pixel on the CSI-2 link |
| 9 | `FLAGS` | 1 | Bit 0: the row a run configures when no mode is staged. Bit 1: the row takes the trigger conversions |
| 10 | `FPS_MAX_MILLI` | 4 | The mode's top rate in thousandths of a frame per second, the rate of its shortest frame. The rate row's `MAX` in the mode reads the same value |
| 14 | `MODE_VALUE` | 1 | The value that selects the row in the `MODE` parameter, what the `MODE` row's `LIVE` reads in the mode |
| 15 | `PIXEL_PHASE` | 1 | The Bayer order of a RAW row before any flip: `0` RGGB, `1` GRBG, `2` GBRG, `3` BGGR. `0xFF` when the device's capture table names none. Every other value is reserved for the sample order of another data type |

A host takes the first row with bit 0 of `FLAGS` as the default, else row 0. The Bayer order in effect is `PIXEL_PHASE` XOR the `FLIPS` parameter's bits. The table never changes while the device is powered.

The codes and their bits are the table of the [NXS Device Interface §6.1](../nxs-device-interface/). A host that needs the depth of a mode whose code the table does not name refuses the mode by its code. `nxs host` refuses such a mode for a passive node, which carries each mode's depth.

### 4.6 The class regions

The `SAMPLES`, `STORE` and `DEVICE` regions hold the NXS Pod's cells, and a device that describes its outputs adds `OUTPUTS`. The offsets below are from each region's base, which the region table gives (§4.3). A `DEVICE` entry's `FLAGS` lists its sub-regions: bit 1 `TIME_SYNC`, bit 2 `CALIBRATION`, bit 3 `DIAG` and bit 4 `CONTEXT`. The NXS Pod door lists all four. The camera door lists `DEVICE` alone of the three regions and none of its sub-regions, and serves `SERIAL` there and 0 in the rest.

| Region | Offset | Cell | Access | Bytes | Meaning |
|---|---|---|---|---|---|
| `DEVICE` | `+0x000` | `SERIAL` | RO | 12 | The device's serial, MSB first: the chip's UID96 on an NXS Pod, an NXS Camera's own serial NUL-padded. Both doors serve it |
| | `+0x010` | `BUILD_INFO` | RO | 64 | The firmware's build record (§6.10) |
| | `+0x050` | `SEAL_CHECK` | RO | 4 | The check value of the key the firmware unseals with (§10.1), zeros where it serves none |
| | `+0x060` | `KEYHASH` | RO | 32 | The KEYHASH TLV of the image the firmware runs, the key its bootloader took (§7.3), zeros where it serves none |
| | `+0x0C0` | `TIME_SYNC` | RW | 32 | The host's clock relation. The device takes a written record at the transaction's stop (§6.8) |
| | `+0x100` | `CALIBRATION` | RW | 256 | The running personality's calibration record in effect, the layout its `INSTANCE_CAL` record names, four blocks on a sampling personality. A write patches the staged copy, `CALIB_APPLY` applies it (§6.9) |
| | `+0x200` | `DIAG` | RO | 16 × 2 | The fault counters and the errno cells (§13) |
| | `+0x300` | `CONTEXT` | RO | 128 | The head and the first two slices of a port Context (§6.15). A module keeps its port Context to itself, so the cells read 0 |
| `SAMPLES` | `+0x000` | `SAMPLE_RECORD` | RO | 128 | The latest sample record (§6.3) |
| | `+0x100` | `SAMPLE_BURST` | RO | 256 | The sample queue, read with a cursor (§6.3) |
| `STORE` | `+0x000` | `STORE_DIRECTORY` | RO | 8 × 16 | What the sockets 0 to 7 hold, entry i the socket i (§6.5) |
| | `+0x080` | `STORE_CRC` | RO | 32 × 4 | The CRC-32 of what each socket holds, cell i the socket i, 0 for an empty socket (§6.5) |
| | `+0x100` | `UPLOAD_CHUNK` | WO | 132 | One chunk of an image upload: a u32 cursor, then up to 128 bytes (§6.1) |
| | `+0x200` | `DFU_CHUNK` | WO | 132 | One chunk of a firmware image or a model, the same shape (§7.3, §6.14) |
| | `+0x300` | `FILE` | RW | 64 | The record of the model partition's file, a FILE socket's during its file session: its name, 32 bytes NUL-padded, then its SHA-256. Zeros on a device with no model partition. A write of the whole region stages the record a session delivers (§6.14) |
| | `+0x400` | `STORE_DIRECTORY_UPPER` | RO | 24 × 16 | What the sockets 8 to 31 hold, entry i the socket 8 + i. It reads 0 on a device of 8 sockets (§6.5) |
| `OUTPUTS` | `+0x000` | `OUTPUTS` | RO | 16 × 32 | The device's output rows, 32 bytes a row, a row whose door reads `0` holding no output (§6.16) |
| | `+0x200` | `GENERATION` | RO | 16 | The first 16 bytes of the SHA-256 the tool computes over the generation the rows belong to, zeros for none (§6.16). The cell reads zeros where the device states no generation, and there the Cyphal register `aliensense.nxs.generation` is absent |

### 4.7 Reserved spans

The spans below are reserved for the growth of the region before them. They read 0 and ignore writes, and a cell placed in one rides a MINOR release (§2).

| Span | Reserved for |
|---|---|
| `0x0006`, `0x0007` to `0x0009`, `0x0019`, `0x001C` to `0x001D`, `0x0025` | the header, read 0 (§2) |
| `0x0032` to `0x003F` | the header |
| `0x004B` to `0x007F` | the command block, before the region table |
| `0x0100` to `0x0FFF` | the regions between the header and the cells |
| `0x1500` to `0x5FFF` | the cells of a device of more than 64 rows, up to `ROW_CAPACITY_MAX` |
| `0x6380` to `0x63FF` | the `DEVICE` region |
| `0x6940` to `0x69FF`, `0x6B80` to `0x6DFF` | the `STORE` region |
| `0x6E00` to `0x6FFF` | the regions between the `STORE` and the `OUTPUTS` regions |
| `0x7210` to `0x73FF` | the `OUTPUTS` region |
| `0x7400` to `0x7FFF` | the regions before the description window |

Region types 7 to 255, the unused record numbers below the vendor records (§10.1) and the rows up to `ROW_CAPACITY_MAX` grow in the same way.

***

## 5. Commands

A command is one write of `CMD_ARG` then `CMD` (`0x0040`, `0x0041`), two bytes after the pointer. Bit 7 (`0x80`) of the opcode is an optional doorbell. A host may write `opcode | 0x80` so that opcode `0` (`LOAD`) is distinguishable from an idle cell. The device masks bit 7 before dispatch. A command that takes no argument ignores `CMD_ARG`, and a host that writes `CMD` alone leaves the argument as it stands.

Every command reports in `CMD_ERROR` and advances `CMD_COUNT` when it is taken. The error cell reads `0` for success, else a positive errno (§13). It reads `0xFF`, pending, from the moment the command is taken until its result lands, and the host polls that edge. A host that cannot tell its own command's result from the previous one's reads `CMD_COUNT` before and after. A command, an announce or a `FILE` model write taken before an earlier result lands keeps `CMD_ERROR` at `0xFF`. The earlier result never lands, though a chunk's error and a procedure's verdict are written as they happen.

So a result lands only while no command, announce or model write taken after its own write armed `CMD_ERROR`. That holds for an `ABORT`'s result too, which pends until the commit it stopped ends. A write refused at a full queue reads `EAGAIN` (§3.2), and no earlier result lands over it.

`REBOOT`, `ENTER_RECOVERY` and `DFU_FINISH` answer with the reset itself. A failed `DFU_FINISH` latches its errno and does not reboot (§7.3).

What a commit says is not a command. The stream and the sampling start and stop through the `STREAM` row, a mode through the `MODE` row, and every parameter through its row (§6.4).

| Opcode | Name | Argument | Action |
|---|---|---|---|
| 0 | `LOAD` | | Close the upload session and run the delivered image: a sampling image on the main VM, a cam personality's image on the camera run. An NXS Module stages a schedule image for `SAVE` and runs none (§6.13). `0` when the device validated the header (§10.1) and parsed the image. `ENODATA`: the chunks are short of `UPLOAD_SIZE`, a transport loss, and the personality loaded before stays. `ENOEXEC`: not a valid personality image. `ENOTSUP`: an image of another format version (§10.1), or a schedule image on an NXS Pod. A function, neural or calibration image takes `ENOTSUP` where the staging buffer holds it, and `EFBIG` at the announce past it (§6.1). A failed parse leaves the no-personality state. The image is transient until `SAVE` |
| 1 | `SAVE` | | Keep the running image in its socket, replacing what the socket held. The socket is the one its execution model takes, or an NXS Module's IMAGE socket (§6.5). `CMD_ARG` is 0. `ENODATA` with nothing loaded, `ENOSPC` when the flash cannot hold the image beside what the store keeps. `ENOTSUP` for a model this device stores no socket for, or an image the store does not take (§6.5) |
| 2 | `DELETE` | socket | Empty the socket. `ENOENT` for an empty socket or one the device does not have |
| 3 | `CLEAR_STORE` | | Empty every socket |
| 4 | `ACTIVATE` | socket | Run the image the socket holds: a `CLICK` image on the main VM, a `CAMERA` image on the camera run. The cam personality then takes its configure from a RUN commit of the `MODE` row (§6.11). An NXS Module runs the graph image of a SCHEDULE-kind socket on its executor and reports it in `VM_STATE` and `VM_ERROR` (§6.13). It starts that socket's root alone, and a root another socket holds keeps running. `ENOENT` for an empty socket, `EBADF` for an image that does not parse. A `CAMERA` image the camera run does not serve also answers `ENOEXEC`, `ENXIO` or `ENOTSUP`, and `ENOENT` where it lacks a record. `EBUSY` while a bring-up runs on the device, the schedule of any socket's root, since `VM_STATE` and `VM_ERROR` hold one verdict. A root that is up does not make the device busy |
| 5 | `ABORT` | | Stop a commit in flight within 50 ms. `0` when one was stopped, `ENOENT` when none ran. The commit ends FAULT with `ECANCELED` |
| 6 | `DFU_BEGIN` | | Open the firmware-update session and erase the staging slot (§7.3) |
| 7 | `DFU_FINISH` | | Close the session, check the staged image, arm the swap and reboot to apply (§7.3) |
| 8 | `REBOOT` | | Reboot the device. A pending swap applies on boot |
| 9 | `CONFIRM_FW` | | Confirm the running firmware so the bootloader keeps it across the next reset (§7.2). Idempotent. `EBUSY` while a session is open |
| 10 | `ENTER_RECOVERY` | | Arm the bootloader's serial recovery and cold-reset into it (§7.4). The reset is the acknowledgement. A failed flag write keeps the device in the application with the errno in `CMD_ERROR` |
| 11 | `STORE_PERSIST` | | Keep the node-ID and the CAN profile the device rows committed, with the device's other rows and the calibration in effect (§6.7) |
| 12 | `CALIB_APPLY` | | Validate the staged `CALIBRATION` record and apply it to the running state (§6.9). `EBUSY` while a session or a procedure holds the device, `EINVAL` for a malformed record |
| 13 | `CALIB_PERSIST` | | Keep the calibration in effect. `ENODEV` with no calibration bank |
| 14 | `PROC_START` | the procedure's place | Start the running personality's procedure at that place of its `INSTANCE_CAL` record (§6.9). `ENOENT` for a place past its procedures, `EBUSY` during another procedure |
| 15 | | | Retired, refused |
| 16 | `PROC_STOP` | | Close the procedure that collects: coverage-gate, solve, self-check, apply. `CMD_ERROR` carries the fit verdict (§6.9) |
| 17 | `IDENTIFY` | | Hold the status LED lit for about 10 s so an operator can locate the NXS Pod. A repeat re-arms the window |
| 18 | `SESSION_ABORT` | | Close an open upload, firmware update or file session, or drop a procedure without solving, from any host. `0` when one was closed, `ENOENT` when none was open |
| 19 | `FILE_BEGIN` | socket | Erase the sink `CMD_ARG` names and open the file session on it (§6.14): `0` the model partition, 16 to 31 a FILE socket. `FILE` reads zeros from here. `ENOTSUP` on a device with neither, `ENOENT` for a FILE socket that takes no file, `EBUSY` while a session holds the device |
| 20 | `FILE_FINISH` | | Close the session and hash the sink's bytes against the staged `FILE` cells (§6.14). `0` keeps the record, `EIO` for bytes that hash otherwise, after which `FILE` reads zeros. A FILE socket's sink checks the file's head and refuses a file of another kind with `EINVAL`. A FILE socket the finish holds serves the CRC-32 of the bytes that landed in its `STORE_CRC` cell. `ENOTSUP` on a device with no model partition and no FILE socket |
| 21 | `CALIB_RELOAD` | | Apply the saved calibration record again in place of the calibration in effect, as every bring-up loads it (§6.9). The identity record where none is saved. `EBUSY` while a session or a procedure holds the device, `ENODEV` with no calibration bank |
| 22 | `RUN_PROGRAM` | socket bit and row | Run one forced program of a root an NXS Module runs, to its end (§6.13). Bit 7 picks the SCHEDULE-kind socket, `0` for `SCHEDULE` and `1` for `SCHEDULE_1`. Bits 6 to 0 give the program's row in that root's `GRAPH_PROGRAMS`. `CMD_ERROR` pends until the run ended, then reads `0` or the step's errno, unless a write taken meanwhile holds it pending (§5). `ENOENT` for an empty socket, a root that is not up or a row past the table. `EINVAL` for a row that is not a `FORCED` program. `EBUSY` while a bring-up runs, or where a camera's capture did not pause inside its bound. On I²C it answers `EBUSY` too while a session holds the device. Over Cyphal a request gets no reply while another transport holds a session. During a pull of the device it answers `STATUS_FAILURE` and leaves `cmd_error` pending (§7.2). An NXS Pod answers `ENOENT` |

***

## 6. Procedures (I²C)

### 6.1 Personality upload

An upload is a session. From the size announce to `LOAD`, the device holds the session for the uploader, and `SESSION` reads `1`. Every step reports its verdict before the next may proceed. A chunk carries its own place in the image, so nothing a chunk writes can land anywhere else.

```d2 title="The personality upload over I²C, from the announce to the stream row"
# The personality upload over I²C (Interface Description §6.1): one session
# from the size announce to LOAD, every step answered before the next, each
# chunk placed by its own cursor.

vars: {
  d2-config: {
    layout-engine: elk
    theme-id: 0
  }
}

shape: sequence_diagram

host: Host
pod: NXS Pod

check: "1. Check for a live session" {
  host <- pod: "read SESSION: 0 (else SESSION_ABORT, or try later)"
}

announce: "2. Announce the image" {
  host -> pod: "write UPLOAD_SIZE (u16, one write)"
  host <- pod: "CMD_ERROR: pending, then 0 (session open) or EBUSY, EFBIG"
}

stream: "3. Write the image, chunks of a u32 offset and up to 128 bytes" {
  host -> pod: "write UPLOAD_CHUNK: offset, bytes"
  host -> pod: "write UPLOAD_CHUNK: offset, bytes …"
}

load: "4. Load" {
  host -> pod: "write CMD = LOAD"
  host <- pod: "CMD_ERROR: pending, then 0 (parsed, running) or ENODATA, ENOEXEC, ENOTSUP; the session ends"
}

run: "5. Start the sampling" {
  host -> pod: "commit the stream row: its STAGED cell, then COMMIT 1"
  host <- pod: "STATE: BUSY, then READY; RUNNER_STATE: MEASURING, or PROBE_FAILED with VM_ERROR"
}
```

1. Read `SESSION`. A value other than `0` names a live session, an upload, a firmware update or a procedure. Release it deliberately with `CMD = SESSION_ABORT` or try later.
2. Announce the image: write the total size to `UPLOAD_SIZE` (u16, one write). The announce arms `CMD_ERROR` with pending, so poll it out. `0` opens the session. `EBUSY` means a session is live. `EFBIG` means the size exceeds the staging buffer (§12).
3. Write the image as chunks to `UPLOAD_CHUNK`. Each write carries the chunk's byte offset as a u32, a multiple of 128, and 128 bytes. The image's last chunk carries its remainder. The device refuses a chunk past the announce with `ENOSPC` and keeps the session. It refuses one of another size or offset with `EINVAL`. Chunks arrive in any order, and a chunk tolerates a rewrite.
4. Write `CMD = LOAD`. Poll `CMD_ERROR` out of pending. `0` means the device validated the header (§10.1) and parsed the image. A sampling image then runs on the main VM, and only then has the upload happened. A cam personality's image runs from the `CAMERA` socket alone, so it serves nothing until its `SAVE` (§6.5). `LOAD` ends the session either way.

   `ENODATA`: the chunks are short of the announce, refused before the parse, so the personality loaded before stays. `ENOEXEC`: the bytes are not a valid personality image. `ENOTSUP`: an image of another format version, one a newer firmware runs (§10.1). A failed parse leaves the device in the no-personality state.

   A cam personality passes through the staging buffer the sampling personality's trailer serves from. From the announce to its `SAVE` the NXS Pod door's description holds no sampling personality's trailer. `DESCRIPTOR_EPOCH` reads `0` meanwhile with no other personality. The sampling keeps running meanwhile, and its samples stay. After the save the device reads the sampling personality back from its socket, every value a commit set included, and the epoch moves on.
5. Start the sampling with a GATE commit of the `STREAM` row (§6.4). A GATE commit of `0` stops it. A load replaces a running personality in place.

A session abandoned mid-stream (a crashed host) opens to the next contender after 5 s of holder silence. The device drops it by itself after 15 s. The partial stage is discarded when the next contender takes over. `SESSION_ABORT` releases it immediately.

### 6.2 Run state

`RUNNER_STATE` is the personality lifecycle. It runs NO\_DRIVER → PROBING → MEASURING from a GATE commit of `STREAM` `1`. It reads LOADING while a GATE commit of `0` holds a loaded personality parked. A commit is accepted before the device starts the probe. Until then the cell still reads the state before the commit, the last personality's MEASURING or PROBE\_FAILED included.

A probe attempt resets the sensor, finds its address and runs the personality's probe. It tries again every 10 ms until 100 ms have passed, at least once. A personality whose first attempt fails enters PROBE\_FAILED. The device then makes an attempt one second after each failed one, until the sensor answers or a host command takes the personality. A sensor that answers moves `RUNNER_STATE` to MEASURING at its first sample, with no command. A register Click pushed in measures within 3 s, and a stream Click within twice its probe's deadline plus one second.

The device reads a camera head's part once at boot, before its doors answer. After that it probes the head only inside a RUN commit of the camera's rows, where it masters the link's bus (§6.4). A failed probe ends its commit FAULT and leaves the store and the description as they were. The camera door's `PROBE` holds the verdict until the next configure.

`PROBE_RETRIES` counts the failed attempts, and `PROBE` holds the last verdict (§4.1). A GATE commit of `0`, a `LOAD` and a reset end the attempts. While PROBE\_FAILED stands, `VM_STATE`, `VM_ERROR`, `STATUS` and the heartbeat keep the values its entry showed.

A `LOAD` the device refuses leaves no personality loaded, and the cell reads NO\_DRIVER.

A RUN commit taken in PROBE\_FAILED starts the personality again from PROBING, and its probe binds the committed values.

The device probes the personality it runs and no other. The store holds one sampling image, in its `CLICK` socket, and a host replaces it by a load and a `SAVE` (§6.5).

A host that caches anything derived from the loaded personality (sample layout, rows) validates the cache against `DESCRIPTOR_EPOCH` (§6.6). The epoch advances on every personality load and on every `ACTIVATE`. A failed probe and the attempts after it leave it as it is.

```d2 title="RUNNER_STATE, the personality lifecycle"
# RUNNER_STATE, the personality lifecycle (Interface Description §6.2).

vars: {
  d2-config: {
    layout-engine: elk
    theme-id: 0
  }
}

direction: down

classes: {
  state: {style: {fill: "#e3ecf7"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 14; border-radius: 8}}
  failed: {style: {fill: "#fff0c2"; stroke: "#b07a00"; stroke-width: 2; font-size: 14; border-radius: 8}}
}

no_driver: "NO_DRIVER (0)\nno personality loaded" {class: state}
loading: "LOADING (1)\nloaded, parked by STOP" {class: state}
probing: "PROBING (2)\nsensor cold-reset, WHO_AM_I read" {class: state}
measuring: "MEASURING (3)" {class: state}
probe_failed: "PROBE_FAILED (5)\nno answer, an attempt every second" {class: failed}

no_driver -> probing: "RUN, or the boot auto-load of the CLICK socket's image"
loading -> probing: "RUN"
probing -> measuring: "the sensor answers"
probing -> probe_failed: "the first attempt fails"
probe_failed -> measuring: "the sensor answers a later attempt"
probe_failed -> probing: "RUN or ACTIVATE"
measuring -> loading: "STOP"
measuring -> probing: "a fourth fault in a row,\nor the sample watchdog"
measuring -> no_driver: "RESET"
loading -> no_driver: "RESET"
```

At every probe attempt the device cold-resets the sensor before reading WHO\_AM\_I. It pulses the shared mikroBUS reset line (assert, hold, release, settle), so every attempt, those after a failed probe included, probes a freshly-reset part. Reset polarity is per-personality. A personality for an active-high-reset part exposes a `reset_active` row, an enum, `1` active-high and `0` active-low. The row is RAM-backed and reverts to its compiled default on reset. The device reads it at bind to drive the correct physical level, and its absence selects the active-low default.

The row is discoverable through the normal parameter path (§6.4). It reflects the part's fixed datasheet polarity rather than a per-deployment override.

### 6.3 Sample readout

`SAMPLE_RECORD`, 128 bytes at the `SAMPLES` region's base (§4.6), holds one record, little-endian throughout:

| Offset | Field | Size | Content |
|---|---|---|---|
| 0 | `latch_time_us` | 8 | Device µs clock at the instant this read transaction latched the record (§6.8) |
| 8 | `timestamp_us` | 8 | The sample's acquisition instant, device µs clock. It is the delivered DRDY edge (or declared frame bound) behind its measure pass, or the commit instant where the pacing carries no event |
| 16 | `seq` | 2 | Sample sequence number, wraps at 2^16 |
| 18 | data | `SAMPLE_SIZE` | Raw sample bytes, ≤ 110 |

Readout is a single (optionally chunked) read of `18 + SAMPLE_SIZE` bytes from `SAMPLE_RECORD`. The device latches the whole record when the transaction first touches the region and serves every byte from that snapshot. `seq`, `timestamp_us`, and data are therefore coherent by construction, with no guard counter and no retry. Compare `seq` against the previous read to detect a new sample. Or pre-check `STATUS` bit 0 with a one-byte read when polling faster than the sample rate. A `seq` moving backward marks a personality restart, so re-read `SAMPLE_SIZE` and the descriptors (§6.6).

Between a personality unload and the next load `SAMPLE_SIZE` serves 0 and the descriptor set is empty (`DESCRIPTOR_EPOCH` = 0, §6.6). A host must treat a 0 size, like a backward `seq`, as transitional: re-read rather than cache it.

Sample content is defined by the personality's `OUTPUTS` rows (name, type, byte order, scale, offset, unit, semantic per field). They travel inside the NXS image and are readable on the device (§6.6), so decoding a sample requires no personality file on the host. The NXS Pod's own report (§9) prints the descriptor set in its `Outputs:` block.

The record always holds the latest sample, so the host can decimate further by polling slower than the device produces. The device's `decimation` row (§4.5) is the device-output gate. At the default `1` the record and `SAMPLE_READY` advance on every sample, `N` advances them only every Nth sample, and `0` stops output entirely. The gate is device-wide: it applies identically to the I²C record and to the Cyphal sample and SI subjects. `STORE_PERSIST` persists it across power cycles. Per-subject SI decimation is a separate refinement thinning only the Cyphal SI fan-out (§8.2.7): the rows `decim.<subject>` over I²C, the `aliensense.nxs.decimation.<subject>` registers over Cyphal.

#### Sample FIFO

The device queues every sample that clears the `decimation` gate. A host therefore reads batches and loses nothing while it is late by less than the queue's depth. Every queued record takes the next FIFO index, a u16 that wraps. The host names the index it wants next, the cursor, by writing two bytes after the register pointer in the transaction that then reads:

```
S addr W | 0x65 | 0x00 | cursor_lo | cursor_hi | Sr addr R | burst … | P
```

The pointer is `SAMPLE_BURST`, the `SAMPLES` region's base plus `0x100`, `0x6500` on an NXS Pod.

| Offset | Field | Size | Content |
|---|---|---|---|
| 0 | `latch_time_us` | 8 | Device µs clock at the first read byte, as in the record (§6.8) |
| 8 | first index | 2 | FIFO index of the first record served |
| 10 | count | 1 | Records in this burst |
| 11 | record size | 1 | Bytes per record, `10 + SAMPLE_SIZE` |
| 12 | pending | 2 | Records still queued behind this burst |
| 14 | records | count × record size | Oldest first, each `timestamp_us` u64, `seq` u16, then the sample bytes |

A burst is at most 256 bytes. The device releases the records before the cursor and serves from it on. A record leaves the queue only once a later cursor has passed it. A repeated read with the same cursor therefore returns the same records, so a failed transfer loses nothing.

A torn read is a failed transfer too. Its sign is a header no device builds: a record size past the sample cap, or a count past the burst. A record stamped past `latch_time_us`, or before the record ahead of it, is one too. Past the last record of the burst the device serves `0x00`. A host reads eight bytes past the last record it wants, and a read that ends in `0xFF` there is torn too. The host repeats a torn read with the same cursor.

A host that reads fewer bytes than the burst advances its cursor by the whole records it received. To start from the present, a host reads the 14-byte header with any cursor and continues from `first index + count + pending`.

When the device has overwritten the record the cursor names, it serves from its oldest record. The first index is then ahead of the cursor, and the difference is the number of samples lost. A difference of 2^15 or more means the device restarted its index, and the host continues from the first index without counting a loss. A personality load drops the queue and the index keeps counting.

The queue serves through a camera run. The device's bus interrupt serves a burst read while `STATE` reads BUSY, and the run holds nothing the read needs. Every program on the host waits out a commit window under the bus lock (§6.4), and the queue keeps its depth of records meanwhile. A run shorter than the queue's depth therefore loses nothing, and a longer one loses the records past that depth.

A host that holds off the device for a painted window loses the records past the queue's depth in that window, and nothing else. At the default depth a 250 Hz personality's queue holds 340 ms. The IMX900 paints 556 ms for its stream gate, which loses 54 records. Its RUN, a configure that parks at its end, paints 4552 ms and loses 1053. The depth is the device's `fifo_depth` row, the record size and the sampling rate.

The queue holds 2048 bytes of records, 85 samples of a 14-byte IMU personality. Its depth is the device's `fifo_depth` row (§4.5), 0 to 255 records. The default 0 is all the storage holds, and a larger value than that is clamped. A commit of the row applies live and `STORE_PERSIST` keeps it. Its Cyphal register is `aliensense.nxs.sample_fifo.depth` (§8.2.7).

### 6.4 Parameters and commits

Every parameter of every running personality is a row (§4.5), and so is every parameter of the device itself. A host reads a row's descriptor in the description. It reads its value in effect at `LIVE` and its range in effect at `MIN`, `MAX` and `STEP` (§4.4). It changes rows by a commit.

The NXS Pod door serves every row. The camera door serves the camera personality's rows at the same indices, and a kernel driver drives them there (§6.11). The device's side of each rule below is in the [NXS Device Interface §8 and §11](../nxs-device-interface/).

**The staged set.** A write of a `STAGED` cell marks its row as staged, and the device keeps the marked rows from one commit to the next. A staging write marks every row whose cell it covers. A host therefore stages adjacent rows in one write and every other row in a write of its own. The IMX900's exposure, rate and gain are rows 0 to 2, one write of 12 bytes after the pointer. Its exposure and gain alone are two writes, since one write across the rate's cell marks the rate too.

The device paints `RUN_MS` for the marked set at the stop of every transaction that wrote a `STAGED` cell. `COMMIT` 1 applies the marked set and clears it. `COMMIT` 2 clears it and changes nothing else. A commit that ends FAULT clears the set too. While BUSY `RUN_MS` reads the bound left of the run in flight, so a host that meets a run can wait it out once.

`COMMIT` is a write of its own, so a staging write the bus cuts applies nothing. The rows it marked stay staged. The host therefore writes `COMMIT` 2 after every failure between its first staging write and a commit the device took. That is a cut staging write, a cut `RUN_MS` read, or a cut `COMMIT` the counts say the device never took.

`COMMIT` 1 is accepted in READY or FAULT. It takes the marked set at the stop, and `STATE` turns BUSY at once. A cell written after it waits for the next commit. An empty set ends READY within 9 ms, clears a FAULT and counts nothing. `RUN_MS` reads 9 with nothing staged, from power-on, a discard and every commit, and the host waits it before its `STATE` read. A `COMMIT` written while BUSY or INERT is ignored, and so is a value other than 1 or 2.

**The epoch.** A host commits under the `DESCRIPTOR_EPOCH` its row indices were read at. Step 1 below reads `STATE` and the epoch in one header read. An epoch that moved ends the attempt as stale, and the host reads the description again before it commits (§6.6). An NXS Pod's indices move when the personalities it runs change, so the epoch guards every commit through its NXS Pod door. The NXS Pod moves the epoch once its new rows are served. A commit it took at the old epoch runs on the rows it was staged for, or ends FAULT with `ESTALE`.

**The windows.** A host commits in the six steps below and holds the host bus from the first to the last. No other transfer of the host then starts against the device's own. A host runs one commit at a time on a device's doors, whichever door and whichever program asks. One committer runs them, so two owners' rows never meet in one staged set.

**The committer.** On a door a kernel door driver is bound at, that driver runs every commit window, its own and each one a program asks for. An NXS Pod's main door goes with its camera door. A program asks through one request, `NXS_DOOR_COMMIT` on `/dev/nxs-door`. The driver holds the I²C adapter's lock from a window's first read to its verdict read, and runs the windows in the order they arrive. `libnxs` asks there for every commit at a door: the tool's, `nxsd`'s, the executor's tick and the camera engine's.

A door no driver is bound at takes its window from `libnxs`, under the bus's lock file. Those hosts are a Mac or a Linux workstation on a USB adapter and an NXS Module. So are a bus whose device tree declares no door node and a passive node's head. There `libnxs` waits out a commit already in flight before it stages a row. It reads the `RUN_MS` that BUSY paints, waits it out once and reads `STATE` again, and BUSY at that read ends the attempt with `EBUSY`.

An asked window that finds BUSY at its first read writes nothing and ends `EBUSY` at once. No commit of this host is in flight then: the NXS Pod overran a bound, or another controller commits. Nothing falls back past a refusal. A node that refuses the open, a loaded driver with no node, and a door the driver does not serve each end the commit (§9.2).

| Step | The host | The device |
|---|---|---|
| 1 | Reads `STATE`, `DESCRIPTOR_EPOCH` and `RUN_MS` in one header read. BUSY past the one wait above ends the attempt with `EBUSY`, INERT refuses it with `ENODATA`, and a moved epoch ends it with `ESTALE` | Ignores a `COMMIT` written while BUSY or INERT. Only the camera door reads INERT, until a run configures the sensor |
| 2 | Writes the `STAGED` cells of the rows it commits, adjacent rows in one write | Marks each row written and paints `RUN_MS` for the marked set at each stop |
| 3 | Reads `RUN_MS` | Serves the time the commit takes, from the `COMMIT` byte to READY, its lateness included |
| 4 | Writes `COMMIT`, one byte, `1` | Takes the marked set at the stop and turns BUSY |
| 5 | Keeps the bus and sends nothing for `RUN_MS` | Masters its own bus for the run and ends it within `RUN_MS` of the `COMMIT` stop |
| 6 | Reads `STATE` once: READY, or FAULT with the errno in `ERROR`. On BUSY it reports the device busy and releases the bus | Serves the end of the run with the marked set cleared. BUSY then is the device's failure |

A `COMMIT` write the bus cut leaves the host unsure whether the device took it. The host waits `RUN_MS`, reads `STATE` once, and reads `APPLY_COUNT` and `FAULT_COUNT` to tell. A count that stood still is a commit the device never took.

**Run times.** `RUN_MS` is the longest bound among the kinds of the marked rows, plus `BOUND_LATENESS_MS`, 5 ms. The lateness is the transfer that may still be in flight when a run reaches its bound. A run that reaches its bound ends FAULT with `ETIME`. A set of rows of two kinds paints the longer bound, and its commit ends FAULT with `EINVAL`.

An NXS Pod paints the bounds of the `CAMERA_MAP` record it serves. An NXS Camera paints its own longest run of the marked kinds, never below the bound its record states plus the lateness. `RUN_MS` therefore reads above 0 for every set of served rows.

A bound is the longest a run of its kind takes. The compiler sums the sleeps and the poll timeouts on each action's path. It adds the transfers at the bus rate with a quarter's margin, and one register retry ladder. The three bounds close the `CAMERA_MAP` record (§10.1).

Both doors paint from the same bounds. An NXS Pod's runs commit through its NXS Pod door, and a sampling or device parameter's run never masters the host's bus. The IMX900 bounds a GATE at 551 ms, the longer of its park and its start, and paints 556 ms for it. It bounds a RUN, the configure and the apply that settles it, at 3996 ms. The RUN parks the sensor at its end, so it paints 3996 + 551 + 5 = 4552 ms. A host waits each painted time out before its `STATE` read.

A record without bounds takes the default bounds: 24 ms for an APPLY, 6000 ms for the other kinds. At the NXS Pod door `RUN_MS` for an APPLY never reads below 9 ms, a 4 ms apply bound plus the lateness. It reads so from the boot and while no cam personality is loaded, so a sampling row's apply is waited out too. The record's bounds time the camera's rows alone, and a sampling or device row paints that 9 ms floor.

The bus is idle when the host reads, so a `STATE` value outside the four is the device's fault, never a torn read. The host never clears the bus: the clocks of a bus clear reach every device behind the serializer.

Outside a window the device answers every transaction, but one: an upload or firmware chunk while its chunk cells hold the last one. The host writes that chunk again (§6.1, §7.3). Any other NAK is a silent address or a fault, and the host reports it as the transaction's error.

**Kinds.** Every marked row shares one personality and one kind, the row's `KIND`. A kind is the mechanism a commit runs by, so every device has the same three:

* **APPLY**: the rows take effect in the running state, together. On a camera that is within the frame under the sensor's group hold: exposure, rate, gain, black level, test pattern and flips. The exposure row clamps under the frame the commit applies, less the sensor's margin. That frame is the period of the rate the same commit stages, or the one in effect. One commit therefore lengthens the frame and the exposure together, past the exposure's painted `MAX`. On a sampling personality an APPLY row is read in place by the running loop.
* **RUN**: the rows are patched into the personality and its configure re-runs once, with every marked row at its new value. A personality with a `STREAM` row takes a RUN with that row's `LIVE` at `0`, and the RUN ends FAULT with `EINVAL` otherwise. A personality without one takes a RUN at any time.

  On a camera the `MODE` row's RUN configures the sensor for that mode with the trigger in effect and reads BUSY throughout. It applies the exposure and gain defaults at the stored frame length, then repaints every `LIVE` cell and every range. The `TRIGGER` row's RUN is a configure too, taken in standby only. A camera's RUN parks the sensor at its end. A sampling personality's RUN re-runs its probe and configure at the new values.
* **GATE**: the `STREAM` or `ENABLE` row, which a personality serves when it has hardware to start. `1` starts the sensor or the sampling, `0` parks it. A personality whose freshness window runs out parks its GATE row itself (§4.5). A RUN leaves the GATE row as it finds it, so a camera's configure in standby ends in standby. Only a GATE commit of `1` starts the sensor, and a RUN taken in PROBE\_FAILED probes it again (§6.2).

**Refusals.** The device judges the whole set before it applies anything, and a refused commit applies nothing. It ends FAULT with `ERROR` 22, `EINVAL`, on a set of two owners or two kinds. So does a row at or past `PARAM_COUNT`, a read-only row, a row whose `STEP` reads 0, or an enum value off the row's list. So does a `KIND` above 2. A RUN needs its personality's `STREAM` row at `0`.

A row the device cannot apply ends the same way. That is an id past its registry, a kind other than the id's, or a row its law cannot convert. So does a device row's value the device refuses, a CAN rate pair off the profiles (§6.7).

A range value outside `MIN`..`MAX` clamps. A commit that ends READY with a row applied increments `APPLY_COUNT` and repaints `LIVE`. A commit that ends FAULT sets `ERROR`, increments `FAULT_COUNT` and leaves `LIVE` alone. A row the set does not hold keeps its value. A driver commits at most once per frame.

**Ranges.** `MIN`, `MAX` and `STEP` hold the range of each range row in the mode and line time in effect. The exposure's `MAX` is the frame in effect less the sensor's margin, under the register's longest frame. An APPLY that moves the frame period therefore repaints it. The device paints the ranges when the personality loads and again after every commit. A minimum rounds up and a maximum rounds down, so every value inside the range is one the sensor takes. `LIVE` reads inside the range, so a value in effect at a bound reads that bound.

A row that names device-read bounds reads the range the device reported after a run, inside the law's (§4.5). While INERT the ranges describe the default row at its shortest frame. The rate's `MIN` is the rate of the register's longest frame, and its `MAX` the rate of the mode's shortest. A host re-reads the ranges after a RUN commit, and the exposure's after an APPLY commit that staged the rate. An enum row's `MIN` reads 0, its `MAX` the count less one, and its values stand in the row or its `ROW_VALUES` record.

**Injected rows.** Some rows are injected by the compiler from a personality's hardware declarations rather than an explicit declaration. `stream` is the GATE row of every personality that streams or samples. `bus` selects the active communication profile among the buses a sampling personality supports (I²C `0`, SPI `1`, §10.2), a RUN row. `i2c_addr` overrides the strap scan, and `reset_active` sets the mikroBUS reset polarity. Their `PRESENTATION` entries name the values: `off` and `on` for `stream`, `i2c` and `spi` for `bus`, `low` and `high` for `reset_active`.

The PWM helper injects two APPLY range rows, `pwm_freq` ∈ `[500, 25000]` Hz and `pwm_duty` ∈ `[0, 100]` %. A host retunes them at run time to drive the mikroBUS PWM pin.

The device's own rows are the NXS Pod door's last trailer, and their owner bits carry its index (§4.5). That trailer carries the node id row's values in a `ROW_VALUES` record and the enum rows' units in a `PRESENTATION` record. There are 13 rows, APPLY rows all, and `STORE_PERSIST` keeps them:

| Row | Id (§4.5) | Values |
|---|---|---|
| `fifo_depth` | `0x0201` | `0` to `255` records (§6.3) |
| `decimation` | `0x0202` | `0` to `65535`, the device-wide gate (§6.3) |
| `decim.accel`, `decim.gyro`, `decim.mag`, `decim.temp`, `decim.press`, `decim.gnss`, `decim.scalar` | `0x0202` | `0` to `65535`, one SI subject's factor (§8.2.7) |
| `can_term` | `0x0203` | `0` off, `1` on (§8.2.7) |
| `can_node_id` | `0x0204` | `0` to `125` and `255`, an enum of the static addresses and the anonymous node (§6.7) |
| `can_bitrate` | `0x0205` | `125000`, `250000`, `500000` or `1000000` `bps`, a wide enum (§6.7) |
| `can_data_rate` | `0x0206` | `125000`, `250000`, `500000`, `1000000`, `2000000` or `4000000` `bps`, a wide enum (§6.7) |

A `decim.<subject>` row names the subject short, since a row's name holds 15 characters, and the Cyphal register keeps the subject's full name.

### 6.5 Personality store

The store keeps one image per socket in flash. A socket is a `StoreSocket`, and its number says its kind (§10.1). The sockets 0 to 15 hold an image the store keeps, and 16 to 31 a file the device writes to its own flash:

| Socket | Value | Holds | Held by |
|---|---|---|---|
| `CAMERA` | 0 | An ENTRIES image: the camera personality the camera door serves | an NXS Pod |
| `CLICK` | 1 | A LOOP image: the Click personality the main VM runs | an NXS Pod |
| `SCHEDULE` | 2 | A graph image, a SCHEDULE image whose trailer carries `GRAPH_SCHEDULES`: an NXS Module's own personality, which its executor runs | an NXS Module |
| `IMAGE_0` to `IMAGE_4` | 3 to 7 | An image a graph image names, an NXS Hub program or a camera personality | an NXS Module |
| `IMAGE_5` | 8 | As `IMAGE_0` | an NXS Module of 32 sockets |
| `SCHEDULE_1` | 9 | As `SCHEDULE`, a second graph image | an NXS Module of 32 sockets |
| none | 10 to 15 | Reserved for images the store keeps | none |
| `FILE_0` to `FILE_15` | 16 to 31 | A file, named by its label (§6.14) | an NXS Module that takes it |

`STORE_TABLE_SOCKETS` is 32, and `STORE_FILE_FIRST`, 16, is the first FILE socket. `STORE_SOCKETS_MAX` is 8, the entries of `STORE_DIRECTORY`. A socket the device does not have reads empty.

`SAVE` keeps the *running* image, the most recent load, in its socket, and replaces what the socket held. An image takes the socket its execution model takes on the device. On an NXS Module a graph image takes the SCHEDULE-kind socket that holds an image of its name, else the first empty one. The SCHEDULE-kind sockets are `SCHEDULE` and `SCHEDULE_1`.

Every other loop, entries or schedule image takes the IMAGE socket by the same rule. `SAVE` puts a function, a neural or a calibration image in no socket. A name past the sockets of its kind is refused with `ENOSPC`.

`CMD_ARG` is 0. The result is reported in `CMD_ERROR` (§13): 0 on success, else a positive errno. `ENODATA` names no image loaded, and `ENOSPC` a flash that cannot hold the image beside what the store keeps. `ENOTSUP` names an image of another format version (§10.1). It also names a model this device stores no socket for, a schedule image on an NXS Pod.

The sockets share the byte budget of a 24 KiB partition with the node config and the calibration record. Two images at the 8192-byte cap fill it. A `SAVE` over a held socket writes the new image beside the one it replaces, so it needs room for both. A `SAVE` that fails or loses power changes no socket, and neither does a `CLEAR_STORE` that fails. A host whose `SAVE` of a held socket is refused `ENOSPC` deletes the socket, saves again and says so in one line.

On an NXS Module the held socket is the one that holds the image's name. Over I²C an entry's name of 8 bytes may be the start of a longer one. There the host deletes the socket only where the type in the running image's records names the same personality. Otherwise it deletes nothing and names the socket in one line. Over Cyphal it goes by the whole name.

An NXS Module's store keeps an image of up to the bytes its firmware states: 8192, 16384 or 32768. The NXS Module serves that number as its row `store_max`. Its `SCHEDULE` socket takes a graph image of up to that size (§6.13). `nxs compose` refuses a larger root with both numbers, `<module>: <root>: a <n> B graph image, past the <m> B <module> serves in store_max`.

The store's layout carries a version byte, and a store any earlier firmware wrote reads as another layout. At boot the store then empties itself and its flash once, and `nxs compose` uploads the declared personalities again. The node config and the calibration record are never touched. A boot that cannot delete the earlier store refuses every `SAVE`, `DELETE` and `CLEAR_STORE` with `EIO`, and the next boot deletes it again. A boot whose store record does not read refuses them the same way, and the next boot reads the record again.

A store command (`SAVE`, `DELETE`, `CLEAR_STORE`, `ACTIVATE`) issued while a session is open, an upload or a firmware push, is refused with `EBUSY`. Persisting a half-streamed stage would surface as a corrupt socket at some later boot. A store landing mid-firmware-push would overwrite the push's latched error detail. A stale session's partial stage is discarded rather than saved.

`DELETE` empties the socket `CMD_ARG` names, an image's or a file's, and moves no other. `CLEAR_STORE` empties every socket. `ACTIVATE` runs the graph image of the SCHEDULE-kind socket `CMD_ARG` names, the socket its `SAVE` landed in.

`STORE_DIRECTORY`, at the `STORE` region's base (§4.6), serves `STORE_SOCKETS_MAX` entries of `STORE_ENTRY_SIZE`, 16, bytes, entry i the socket i. `STORE_DIRECTORY_UPPER`, at `+0x400`, serves the sockets 8 to 31, entry i the socket 8 + i.

An entry holds the socket's state, a `SocketState`: `0` EMPTY, `1` HELD, `2` RUNNING. RUNNING says the socket's image runs on the main VM or at the camera door. An `ACTIVATE` of the `CLICK` socket answers before the runner reports, so an entry that read HELD reads HELD until the runner's next status. An entry that already read RUNNING keeps reading RUNNING, since the runner's last status still names that socket. On an NXS Module RUNNING says the schedule's last run ended 0.

The entry goes on with the image's execution model (§10.1) and its size as u16. Then come its format major and minor, its parameter and output row counts, and the first 8 bytes of its name.

A FILE socket's entry serves its state and the first 8 bytes of its label alone, and every other byte reads 0. Its size reads 0 too, since the device serves no length for a file. The zero bytes are room for a later MINOR release (§2). A host reads the kind from the socket's number. A file's identity is its socket and its CRC-32 in `STORE_CRC`. A host decides present or missing by the CRC-32 alone, never by the label, which is for people and may collide.

`STORE_CRC` follows at `+0x080`, a u32 for each of the 32 sockets: the CRC-32 of what the socket holds, `0` for an empty socket. A device of 8 sockets, an NXS Pod, reads 0 in `STORE_DIRECTORY_UPPER` and in the cells 8 to 31. The NXS Pod door's description holds the trailers of the running personalities and the NXS Pod's own (§4.5). A socket whose personality does not run shows in its directory entry and its CRC alone. The bytecode is never served, and a socket that holds no image serves zeros in its entry.

On boot an NXS Pod runs its `CLICK` socket's image on the main VM and its `CAMERA` socket's image on the camera run. The camera run serves the `CAMERA` socket's image alone, never a loaded image. A `SAVE` to that socket serves the saved image at once, in place of the one served before. `ACTIVATE` runs a socket's image again (§5).

### 6.6 Output descriptors

Each loaded sampling personality declares how its sample bytes decode, one output row per field in the `OUTPUTS` record of its trailer (§4.5, §10.1). The NXS Pod serves the rows with the scale in effect in their `SCALE` field. Fields are packed in declaration order, and their widths sum to `SAMPLE_SIZE`. A numeric field's width follows its type, and a string field's width is its count. With no personality loaded the set is empty: `OUTPUT_COUNT` and `DESCRIPTOR_EPOCH` read 0, and `SAMPLE_SIZE` serves 0 until the next load (§6.3).

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `NAME` | 16 | ASCII, NUL-padded: the field's name |
| 16 | `UNIT` | 6 | ASCII, NUL-padded: the unit after scale and offset |
| 22 | `SEMANTIC` | 2 | The semantic category code below, `0` generic |
| 24 | `TYPE` | 1 | The field type code below |
| 25 | `FLAGS` | 1 | Bit 0: big-endian in the sample. Bit 1: a string payload |
| 26 | `COUNT` | 2 | Elements of the field, or the width of a string payload in bytes |
| 28 | `AT` | 2 | The field's byte position in the sample record's data. Positions may gap, since binary-record personalities map fields onto scattered offsets |
| 32 | `SCALE` | 8 | f64: the factor from the raw value to the field's unit |
| 40 | `OFFSET` | 8 | f64: the offset after the scale |

Physical value = raw × scale + offset, in the field's unit. The scale the row serves is the *effective* scale. It is the personality's base factor already multiplied by any linked parameter's live value, for example an IMU's full-scale range. So `raw × scale` decodes to correct SI at the current range with no re-read of the personality image. A commit that moves a linked parameter therefore changes the description, and `DESCRIPTOR_EPOCH` advances. The same effective scale backs the Cyphal `GetOutputInfo` service and the `si.sample.*` projection (§8.2.8).

Field type codes:

| Code | Type | Width |
|---|---|---|
| 0 | int8 | 1 |
| 1 | uint8 | 1 |
| 2 | int16 | 2 |
| 3 | uint16 | 2 |
| 4 | int32 | 4 |
| 5 | uint32 | 4 |
| 6 | float32 | 4 |
| 7 | float64 | 8 |
| 8 | string | `COUNT` |

Semantic category codes (0 when no category applies, and codes are append-only):

| Code | Semantic | Code | Semantic |
|---|---|---|---|
| 0 | generic | 7 | mag\_x |
| 1 | accel\_x | 8 | mag\_y |
| 2 | accel\_y | 9 | mag\_z |
| 3 | accel\_z | 10 | temperature |
| 4 | gyro\_x | 11 | pressure |
| 5 | gyro\_y | 12 | humidity |
| 6 | gyro\_z | 13 | nmea |

Geodetic semantic codes (the structured-GNSS group, projected onto the standard `reg.udral…geodetic.PointStateVarTs` subject):

| Code | Semantic | Code | Semantic |
|---|---|---|---|
| 14 | latitude | 19 | vel\_down |
| 15 | longitude | 20 | pos\_h\_acc |
| 16 | altitude | 21 | pos\_v\_acc |
| 17 | vel\_north | 22 | vel\_s\_acc |
| 18 | vel\_east | | |

Scalar SI semantic codes (each projected onto the matching `uavcan.si.sample.<quantity>.Scalar` subject, §8.2.8):

| Code | Semantic | Code | Semantic |
|---|---|---|---|
| 23 | angle | 29 | luminance |
| 24 | voltage | 30 | mass |
| 25 | current | 31 | torque |
| 26 | distance | 32 | speed |
| 27 | force | 33 | flow |
| 28 | frequency | | |

GNSS epoch semantic codes, with no standard-subject projection. They identify a receiver's time solution for epoch-aware consumers, and the ROS 2 bridge's receiver-epoch stamp mode keys on the pair:

| Code | Semantic | Code | Semantic |
|---|---|---|---|
| 34 | time\_of\_week | 35 | fix\_type |

Descriptor reads race a load or an activation another host commands (§6.2), so a host validates a descriptor set with `DESCRIPTOR_EPOCH`:

1. Read `DESCRIPTOR_EPOCH` (e₀) with the header. On an NXS Pod 0 means no descriptors are readable, since it holds no personality. An NXS Camera reads 0 always (§6.12).
2. Read `DESC_SIZE` and the description through the `DESCRIPTION` window, page by page (§4.5).
3. Read `DESCRIPTOR_EPOCH` again (e₁). If e₁ = e₀ the set is coherent. Cache it keyed by e₀. Otherwise restart from step 1.

An NXS Pod also serves 0 while it has not followed a load. It follows each load within about 100 ms, once no upload holds the staging buffer. `libnxs` caches no set it reads at epoch 0. A set at epoch 0 whose rows do not add up is such a load. `libnxs` reads it again until the `RUN_MS` the door paints has passed, then answers `EAGAIN`. The camera door serves 0 only while the camera personality's own bytes move.

A cached set remains valid exactly while `DESCRIPTOR_EPOCH` still reads e₀. Re-check it before trusting a cached sample layout, and commit under it (§6.4). The epoch advances on every personality (re)load, which changes the trailers the NXS Pod door serves (§4.5). It advances again when the device reads the sampling personality back after a cam personality passed through the staging buffer (§6.1). A re-upload under the same personality name may carry different fields, so equality of the personality name guarantees nothing.

Each door counts the changes of its own description. The camera door serves the cam personality's trailer alone, so its epoch moves at a load or a clear of the cam personality. A load of the Click's personality, its upload and a rescale of its outputs leave it. A kernel driver that binds its commits to the camera door's epoch therefore commits through every change of the Click's panel.

### 6.7 Commissioning (identity)

The node-ID and the CAN bit-timing profile are three device rows (§6.4): `can_node_id`, `can_bitrate` and `can_data_rate`. `can_node_id` is an enum row of `0` to `125`, the static addresses, and `255`, a deliberately anonymous node. Its 127 values ride a `ROW_VALUES` record (§4.5). A value off the list, 126 to 254 among them, ends FAULT with `EINVAL`. 126 and 127 are reserved for diagnostic and host tooling. The commissioning command stages 255 with `run commission --node-id 255`.

`can_bitrate` and `can_data_rate` are wide enum rows in bit/s: the arbitration rate and the data-phase rate of the profiles the device realizes. A profile is a pair, so the two rows are judged together at the commit. A commit that names one row pairs it with the other in effect. A pair off the profiles ends `FAULT` with `EINVAL`. Equal rates select Classic CAN, a higher data rate CAN FD.

| Step | Cell / command | Effect |
|---|---|---|
| 1 | read the rows' `LIVE` cells | the identity the next boot runs, the compiled defaults on a factory-fresh device |
| 2 | commit `can_node_id`, or `can_bitrate` and `can_data_rate` in one commit (§6.4) | stage the identity. `STATE` ends `READY`, or `FAULT` with `EINVAL` for a rate pair off the profiles |
| 3 | write `CMD = STORE_PERSIST` | keep it. Poll `CMD_ERROR` out of pending: `0` = OK |
| 4 | write `CMD = REBOOT` | the new node-ID and CAN profile take effect on boot |

Identity is fixed when the Cyphal node is constructed, so steps 2 and 3 persist it and step 4 applies it. The same `STORE_PERSIST` snapshots the device's other rows and the calibration record in effect. Those rows are the FIFO depth, the termination, the `decimation` gate and the per-subject factors. A Save on this transport commits what a Cyphal Save does. The subject-IDs are Cyphal registers alone, `uavcan.pub.<subject>.id`, persisted by the Cyphal Save (§8).

A factory-fresh device needs none of this: it is plug-and-play at the compiled defaults.

### 6.8 Time synchronization

All device timestamps are one monotonic µs clock counting from device boot. They are `timestamp_us` in the sample record (§6.3), in `RawSample` (§8.2), and in the SI subjects (§8.2.8). The device additionally serves that clock's *current* value on every transport. A host can therefore measure the device→host clock offset with a bounded error and translate acquisition timestamps into its own time domain:

* **I²C**: `latch_time_us` in the sample record is stamped when the read transaction latches the record. The host's clock readings immediately before and after that transaction bracket it, so every sample poll doubles as one sync observation.
* **Cyphal (serial and CAN)**: the read-only `aliensense.nxs.time_us` register, natural64 (§8.2.7), returns the clock at request service time. The host brackets the `register.Access` round trip.

The estimation recipe is the standard two-way method (RFC 5905). For each exchange with host clock readings `t0`/`t1` around a device reading `d`, the host−device offset candidate is `(t0 + t1)/2 − d` with error bounded by `(t1 − t0)/2`. Keep the minimum-round-trip exchange over a sliding window (~30 s) and fit drift across the window, since the device clock is oscillator-driven, tens of ppm.

Over I²C take the bus before the first stamp. A program that reads through `libnxs` shares the bus with `nxsd` and its bridge. A read waits inside the call while another program holds the bus. A stamp ahead of that wait counts the wait as the device's, all of it before `d`. Half of it then goes into the offset, up to 17 ms beside `nxsd`, and no later exchange tells of it.

So hold the bus with `nxs_bus_lock` around the two stamps and the read. `bus` is the handle the NXS Pod was opened on, by `nxs_device_open_i2c`. Read the clock once before the first exchange, since an NXS Pod's first read also looks up its register layout:

```c
#include <time.h>

#include <redbrain/nxs/nxs.h>
#include <redbrain/nxs/nxs_device.h>

/* One exchange with the clock of an NXS Pod on I2C: the bus first, then a stamp on each side of the read. */
int exchange_clock(nxs_bus *bus, nxs_device *device, int64_t *offset_ns, int64_t *bound_ns) {
    struct timespec sent;
    struct timespec landed;
    uint64_t device_us = 0;
    int rc = nxs_bus_lock(bus, 1000);
    if (rc != 0) {
        return rc;
    }
    clock_gettime(CLOCK_MONOTONIC, &sent);
    rc = nxs_device_time_us(device, &device_us);
    clock_gettime(CLOCK_MONOTONIC, &landed);
    nxs_bus_unlock(bus);
    if (rc != 0) {
        return rc;
    }
    const int64_t t0 = sent.tv_sec * INT64_C(1000000000) + sent.tv_nsec;
    const int64_t t1 = landed.tv_sec * INT64_C(1000000000) + landed.tv_nsec;
    *offset_ns = (t0 + t1) / 2 - (int64_t) device_us * 1000;
    *bound_ns = (t1 - t0) / 2;
    return 0;
}
```

The library's own exchanges take the bus this way: those of a stream, of `nxs_device_time_sync` and of the `nxs` tools. Over Cyphal leave out the two lock calls, since the NXS Pod has no `nxs_bus` there. No lock tells when that link was free, so a delay stays inside the round trip.

A host clock that NTP slews leaves the fitted drift behind for minutes, and the projection with it. An exchange tells of that. Where the projection lies further from its offset than its whole round trip, the exchange is nearer to the truth for certain. Project from it then, and leave out the exchanges before it.

The bound of an offset projected from such exchanges comes from the exchanges themselves. Each holds the offset within half its round trip, at its own instant. From there two clocks part by at most 1000 ppm. That is 500 ppm of the device's drift and 500 ppm of a host clock that NTP slews.

So take the projection's distance from one exchange, add half of its round trip and 1000 ppm of the time since it. The least over the recent exchanges is the bound. The `bound` a host pushes is this one, as the push leaves. A time daemon that slews faster than 500 ppm, as `chrony` may, can put the error past the bound for some exchanges.

An NXS Pod that restarts begins a new clock. Its next exchange then gives an offset outside the two error bounds and the 1000 ppm. Read the clock once more there. If the second exchange agrees with the first, drop the window and start from the two.

Repeating an exchange at ~1 Hz holds the projection error near the per-wire floor. That floor is ~100 µs on I²C (the host masters a ~200 µs transaction), a few hundred µs on CAN-FD, and 1–2 ms on serial. On serial the exchange shares a half-duplex link with the sample stream. `nxs ros2 --stamp synced` implements exactly this. The surfaces are standard reads, so any host can.

The host can additionally push its estimate down, giving the device a synced timescale, mesh time, beside its untouched local clock. The push is volatile and expires. Each record carries its own validity window, the discipline decays that long after the push applies, and every consumer falls back to local behavior. The window is the pusher's receipt timeout expressed as a duration. The `nxs` tools push ten times their refresh cadence, so ten consecutive lost pushes end the discipline. A zero window is malformed and the device rejects the record.

* **I²C**: write the 32-byte record to `TIME_SYNC`, the `DEVICE` region's base plus `0x0C0`, in one transaction. Its first 20 bytes are the push, in this order.

  * offset, i64 LE, µs
  * bound, u32 LE, µs
  * rate, i32 LE, parts per billion
  * validity window, u32 LE, µs

  The device applies the push at the transaction's stop, ignores the bytes past it, and re-arms the window for the next push. A read serves the live state in the same 32 bytes. That is the push fields, a source byte at 20 (0 none or stale, 1 host), a validity byte at 21, then reserved bytes.

  A host reads the `DEVICE` entry's `FLAGS` before a push. An NXS Module that is its rig's time master lists no `TIME_SYNC`. `libnxs-pod` then pushes nothing and keeps its offset from the clock reads.
* **Cyphal**: write `aliensense.nxs.time_sync` in one `register.Access`, as `integer64[4]` (offset µs, bound µs, rate ppb, validity window µs). A read serves `integer64[5]`, which is offset, bound, rate, validity window, source.

While a discipline is fresh, the SI subjects' `SynchronizedTimestamp` fields carry mesh time (the local clock mapped through the pushed offset and rate). Undisciplined, they carry the local clock. The subjects of the scalar block (§8.2.8) carry the local clock always. `RawSample.timestamp_us` and the sample record stay the local clock always. The rate term extrapolates the estimator's fitted clock skew between pushes. The mesh error therefore does not grow at the oscillator differential over the push interval.

While a discipline stays valid, mesh time is continuous and monotonic across pushes. A correction of 1 ms or less is absorbed by slewing at 500 ppm, never by stepping. The first discipline, a re-acquire after staleness, and a correction beyond 1 ms apply as a step. The status LED renders its pattern from the synced second while disciplined, so synced NXS Pods blink in phase. `nxs compose` seeds the discipline at converge.

A resident pusher keeps it fresh. That is the ROS 2 bridge that serves the NXS Pod, run by `nxsd` or by hand.

### 6.9 Calibration

The device stores one per NXS Pod calibration record. It holds an affine correction `v_out = M·v + b` (M 3×3 row-major, b 3×1) per vector bucket, the buckets being acceleration, angular velocity, magnetic field. It also holds a scalar encoder zero-offset added to the `angle` output, the sum wrapped into \[0, 2π). The correction applies in the SI tier only. The `uavcan.si.sample.*` subjects (§8.2.8) carry calibrated values, while the `RawSample` stream and the I²C sample record (§6.3) carry raw counts. A host that applies the served record to its own raw decode reproduces the SI subjects exactly.

The mount rotation composes on top of each bucket's affine (effective affine = R·M, R·b). It is the running sampling personality's `orientation` row (`MOUNT_ORIENTATION`, §4.5), one of the 24 axis-aligned proper rotations. A commit of the row applies it live and moves no `CALIBRATION_EPOCH`. A host that streams therefore reads the row beside that counter. A personality without the row composes no rotation. The record carries none: its byte 1 is reserved.

The rotation code names the board's physical mounting rotation relative to the vehicle frame. The device applies that same rotation to measured vectors, so a board mounted with the named rotation reports vehicle-frame values. Verification anchor: a level board with `ROLL_90` set reads gravity on −Y, and the physically rolled board (+Y up) reads +Z.

Each solved bucket carries a personality tag: the FNV-1a 32-bit hash of the personality it was solved against. The hash is taken over the personality name, the bus kind, and the latched device address, and 0 = unguarded. Two identical Clicks on one panel therefore hash to different tags, so a swap between them is refused rather than silently accepted. A tagged bucket whose tag mismatches the running personality contributes only the mount rotation, never the stale affine. The encoder zero carries its own tag.

**Record layout.** 256 bytes, packed little-endian, in four 64-byte blocks. Block 0 is the header, and block 1 + v is vector bucket v, the buckets in order acceleration, angular velocity, magnetic field. Reserved bytes read 0, and a write leaves them 0.

| Block | Offset | Field | Type | Content |
|---|---|---|---|---|
| 0 | 0 | `version` | u8 | record-layout version, 2. The firmware also reads a version-1 record, written by v1.0.0 and v1.1.0, and keeps its calibration. It ignores byte 1 of that record, the mount rotation the NXS Pod held until then. A stored record of another version is discarded at boot in favour of identity defaults |
| 0 | 1 | `reserved` | u8\[3] | 0 |
| 0 | 4 | `encoder_zero` | f32 | radians added to the `angle` output, the sum wrapped into \[0, 2π) |
| 0 | 8 | `encoder_tag` | u32 | encoder-zero personality guard, 0 = unguarded |
| 0 | 12 | `reserved` | u8\[52] | 0 |
| 1 + v | 0 | `m` | f32\[9] | the bucket's M, row-major |
| 1 + v | 36 | `b` | f32\[3] | the bucket's b |
| 1 + v | 48 | `driver_tag` | u32 | the bucket's personality guard, 0 = unguarded |
| 1 + v | 52 | `reserved` | u8\[12] | 0 |

**Record write.** The record is the `CALIBRATION` cells, the `DEVICE` region's base plus `0x100`:

| Step | Cell / command | Effect |
|---|---|---|
| 1 | write `CALIBRATION` (256 B, in writes of any length) | patch the staged copy at the written offsets. The stage seeds from the running record at boot and after every apply, so a write of one block changes that block alone |
| 2 | write `CMD = CALIB_APPLY` | validate + apply to the running state. Poll `CMD_ERROR` out of pending: `0` = applied, `EBUSY` = a session or a procedure holds the device, `EINVAL` = malformed record |
| 3 | write `CMD = CALIB_PERSIST` | persist the running record to NVS. Poll `CMD_ERROR`: `0` = committed, `ENODEV` with no calibration bank. This save leaves the device rows alone, so it is a distinct command from `STORE_PERSIST` (§5) |

Step 2 changes the running state immediately, with no reboot. Step 3 is the unified Save of the running/startup model (§8.2.7). An applied record that is not persisted reverts at power-cycle.

`CMD = CALIB_RELOAD` in place of step 3 ends an applied record with no power-cycle. The device applies the saved record again, the load every bring-up runs, and the identity record where none is saved. Poll `CMD_ERROR`: `0` = applied, `ENODEV` with no calibration bank.

The tool's `calibrate` program ends at step 2: its result is applied and unsaved. Its `save` program is step 3, which writes the saved record that every bring-up of the NXS Pod applies. Its `discard` program writes `CALIB_RELOAD` and restores the saved record in place of an unsaved result (§9). Over Cyphal the same reload is `CAL_RELOAD` (0xA010).

Over Cyphal the same two steps are the calibration registers and `aliensense.nxs.calibration.commit` (§8.2.7). Field writes stage, the commit applies the staged record whole, and Save persists it. Staging is what keeps the SI subjects from publishing under a partly-updated record. A host changing several buckets would otherwise emit one bucket's new coefficients beside another's old ones for the remaining round trips. `aliensense.nxs.calibration.dirty` reads `1` while staged and running differ. Writing `0` to `calibration.commit` discards the staged edit and re-seeds the stage from the running record, the reset for an abandoned or failed edit.

A commit refused `ECANCELED` (an on-device solve landed mid-edit) also discards the stage, so the host re-reads and re-stages on a fresh copy. A validation refusal keeps the stage for a single-field correction.

**Record read-back.** A read of the region serves the running record. `CALIBRATION_EPOCH` (`0x0024`) is the record's change counter, the same value the `aliensense.nxs.calibration.epoch` register serves over Cyphal. A host brackets its read on it: read the counter, the record, the counter again, and retry when it moved. That is the `DESCRIPTOR_EPOCH` idiom (§6.6), identical on both transports.

**On-device procedures.** Two solves run on the device itself, so a Cyphal autopilot or any I²C master drives them with no host tool. A procedure is a session: `SESSION` reads `3` while one runs, and the device refuses the overlap. A procedure start while an update or upload session is live answers `EBUSY`, on either transport. So does starting an update while a host-commanded procedure runs. The boot-automatic gyro pass, which arms on the runner's first `MEASURING`, is the exception. It is the device's own housekeeping, so any host claim stops it and takes the session, keeping the previous boot's bias.

A host claim is a personality upload, a store command, `DFU_BEGIN` or `BEGIN_SOFTWARE_UPDATE`. A calibration start that joins that pass makes it the host's, and it then refuses like any other host-commanded procedure.

`PROC_START` takes the procedure's place in the running personality's `INSTANCE_CAL` record, and an IMU personality names `gyro` at `0` and `mag` at `1`. `PROC_STATE` carries the state: `0` IDLE, `1` WAITING for stillness, `2` RUNNING the gyro average, `3` COLLECTING the mag rotation. `PROC_DETAIL` carries the detail: the gyro percent averaged, or the mag rotation coverage of 14. Of that coverage 12 is the stopping point at which a host asks the solve, and the answer can still be `EAGAIN`.

`CMD_ERROR` carries the completion verdict. A procedure has finished when `PROC_STATE` returns to idle. Read the verdict in the same poll that observes the idle state. `CMD_ERROR` is shared with every command, and the next command replaces it.

* **Gyro still-average**, `PROC_START` at `gyro`: the device waits for stillness (a per-axis peak-to-peak gate), then averages 400 samples in two halves of 200. It writes `b = −mean` of the two halves into the running record once their means agree within 0.1 degree a second on every axis. The command result is acceptance only, and a commanded run times out after 60 s. The completion verdict lands in `CMD_ERROR` on the idle edge: it reads 0 while the average runs, then the errno when `PROC_STATE` returns to idle. The same procedure also runs once automatically at boot, on the runner's first `MEASURING`. It completes on a still boot and gives up with `ETIMEDOUT` after ~15 s of motion, leaving the stored bias untouched.

  Two halves that disagree keep the procedure running with no verdict, and the later half becomes the earlier one. Where the personality serves acceleration, the halves' mean accelerations must also agree within 0.2 m/s², so a pass waits while gravity's direction moves. The boot pass looks at no sample for its first 2 s, while the gyro settles after its rail comes up.
* **Mag in-situ ellipsoid**, `PROC_START` at `mag` then `PROC_STOP`: `PROC_START` begins collection. The vehicle is rotated through all attitudes while the device accumulates float64 normal-equation sums, and no sample cloud is stored. `PROC_STOP` coverage-gates, solves, self-checks, and applies. Its `CMD_ERROR` is the fit verdict: 0 = applied, `EAGAIN` = insufficient coverage, `ERANGE` = degenerate, non-ellipsoid fit. `EBADMSG` = failed the sphere self-check, where the calibrated |B|² spread over the accumulated cloud exceeds the gate. Every failure keeps the previous calibration.

  `EAGAIN` alone leaves the collection open and restarts its give-up window. A host that reaches the progress byte's stopping point and is told "not yet" keeps rotating and stops again rather than starting over. A stop after the window finally expires answers `EINVAL`, no collection open. Coverage is only decided once the fit has divided the mount's own distortion out, so the progress byte is an estimate. `Cmd::SESSION_ABORT` drops a procedure without solving, for a host that wants to cancel rather than commit. Over Cyphal the same release is `CAL_ABORT` (0xA00D).

  The solve preserves the RMS field radius, and the procedure runs mounted in the vehicle. The iron the fit removes belongs to the installation, not the NXS Pod.

Accelerometer calibration is a host-side procedure: a gravity-magnitude fit (per-axis scale and offset) over six poses, checked against two held-out poses. The `nxs` tool solves it and uploads it through the ordinary record write, Integration Manual §4.9. There is no dedicated reset command. The reset writes the identity affine, M = I and b = 0, into the buckets it resets and applies the record. `nxs <nxs-pod> run calibrate reset` performs exactly that, and `nxs <nxs-pod> run save` keeps it.

### 6.10 Build identity

The firmware's exact build is served as its `git describe` string, `vMAJOR.MINOR.PATCH-N-gSHA`, in `BUILD_INFO`, the `DEVICE` region's base plus `0x010`. `N` counts commits above the release tag, `0` at the tag itself, and `SHA` is the short commit hash. `-dirty` is appended when the image was built from an uncommitted tree. The record is 64 bytes, NUL-padded, read-only, one read.

The string is the same value the Cyphal `aliensense.nxs.fw.describe` register serves, and the SDK's `read_fw_version()` returns it verbatim on every transport. `FW_VERSION_MAJOR`, `FW_VERSION_MINOR` and `FW_VERSION_PATCH` (§4.1) serve the numeric triple.

### 6.11 Cam personality

A cam personality is an NXS image whose execution model is `ENTRIES` (§10.1). It holds the sensor's probe, configure, apply, park, start and trigger programs as VM bytecode. It holds its parameter rows, its mode table and the law that converts a parameter's public value into the sensor's units. It is uploaded and saved like any personality (§6.1, §6.5), and the store keeps it in its `CAMERA` socket. An NXS Pod runs it on a second VM instance bound to the NXS Pod side bus. The main VM meanwhile serves the sampling personality from the `CLICK` socket, and an NXS Camera runs its own logic instead (§6.12).

The camera run serves the `CAMERA` socket's image alone, never a loaded image. A `LOAD` leaves a cam personality in transit to that socket, so it serves nothing until its `SAVE` (§6.1). The device serves the socket's image at boot, at once after a `SAVE` to it, and on `ACTIVATE` (§5, §6.5). An activation the NXS Pod refuses leaves the camera it serves as it was.

A served image's trailer is served at both doors, the first of the NXS Pod door's description and the camera door's one trailer. Its rows are therefore rows 0 onward at both doors. The camera door serves them alone, so a kernel driver bound there sees nothing but the camera. The NXS Pod door serves them beside the sampling personality's rows and the device's own.

A delete of the `CLICK` socket leaves the cam personality's trailer first in the NXS Pod door's description, so its rows keep their indices. The values in effect and a commit in flight stay.

The camera is driven entirely by commits (§6.4). A RUN commit of the `MODE` row configures the sensor and leaves it in standby. A GATE commit of `STREAM` parks or starts it, and every camera's personality serves that row. An APPLY commit sets exposure, rate, gain and the other APPLY rows within the frame. A RUN commit of the `TRIGGER` row converts the trigger in standby.

The owner of the NXS Hub's bus brings an NXS Pod up through the NXS Pod door. That owner is the daemon or an NXS Module running the graph image. It first commits the parameters the graph derives, the line time of a synced pair for one. Their rows carry bit 2 of `FLAGS`, and a kernel driver offers them read-only. Then it commits the mode. The kernel driver of the host that receives the stream drives the camera door at frame rate.

The NXS Pod's law is the `CAMERA_MAP` record ([NXS Device Interface §6.1](../nxs-device-interface/)). It converts a standard row's public value, in the row's unit, into the VM's run values in the sensor's units, and back for `LIVE`. A row the law cannot convert ends a commit FAULT with `EINVAL`. A sampling personality's row is the VM's own parameter and needs no law.

An NXS Pod reads the part of the sensor on its head through the part probe its cam personality's `CAMERA_MAP` record closes on (§10.1). It reads at boot, before its doors answer, and between a configure's probe and configure programs until a read names the part. In both windows no host transaction is in flight with the NXS Pod. The read wakes the head, reads the part register and puts the head back to rest. The boot read tries a silent head for 500 ms, `CAM_PART_WAIT_MS`, and the RUN bound carries the configure's read.

A configure takes the part in the run value the record names for it, `part`, so its program selects the part's settings. A part that reads unknown leaves the program's default.

The `PART` row, read-only, reads the part the last read named. It reads `0` UNKNOWN before any read named one and after an upload until the next configure. A personality without a probe serves no `PART` row. A read that fails, or reads a code the probe names no part for, leaves the row as it stands.

The NXS Pod door powers up READY, since it always takes the NXS Pod's own rows. The camera door stays INERT until a RUN commit through the NXS Pod door configures the sensor. There `LIVE` reads `0` but for the `PART` row, `STEP` reads `0` and `COMMIT` is ignored. Until that RUN the NXS Pod door takes only the camera personality's RUN rows, and its APPLY and GATE rows read `STEP` 0.

The camera door's description is served as soon as the `CAMERA` socket's image runs. After the first run the values in effect follow the sensor, and a driver that reads `STATE` sees READY. An NXS Pod whose camera personality is replaced, or whose first configure ends other than DONE, is INERT at the camera door. The NXS Pod door reads FAULT with the errno in `ERROR`, and the next RUN commit through it retries. Once a configure ended DONE, a run that ends other than DONE reads FAULT at both doors with the errno, and the next commit retries.

While a commit runs, the device masters the NXS Pod bus and the host holds off as §6.4 says. The device re-asserts a terminal `STATE` while it idles, so a host that reads late still reads it. A commit that a bus error cuts fails after the device's own retries and ends FAULT with `EIO`. The retries are 5 of them 50 ms apart for a run, and 2 of them 1 ms apart for an apply. A run that reaches its bound ends FAULT with `ETIME`.

A hard poll of a sensor register that times out ends `ETIMEDOUT`, and a soft one records the miss and continues. A personality whose declared I²C clock ceiling is below the NXS Pod bus's rate is refused with `ENOTSUP` before the run touches the sensor.

### 6.12 An NXS Camera

An NXS Camera serves the camera door's cells and its own description, and nothing else. It has no personality upload, no sessions, no time discipline and no firmware update. It powers up READY in its default row with its `STREAM` row's `LIVE` at `0`, its rows' ranges painted. Its description is one trailer, its cam personality's, which reads byte for byte as the compiler wrote it (§10.1). Its serial is `SERIAL` and its bitstream version the `FW_VERSION_*` cells. A tool therefore reads an NXS Camera as any block, and the host never uploads the personality.

The [NXS Device Interface](../nxs-device-interface/) states this door from the device's side: its power-on values, its conformance checks and worked examples.

That personality is of the `native` law family and describes the rows and the mode table the camera serves. `nxs personality records <path> --rom c` prints the cells it fixes, the camera's ROM, as a C header (§9). The cells are the header's constants, the region table and the description. The tool reads its rows and sets a parameter by name as a driver does, under the host's bus lock. With no NXS Pod door answering, `nxs -t i2c -b <bus> -a 0x31 run check` proves the door on a connector's own bus against the description it serves (§9).

`MAP_ID` reads `0xC4`, `DOOR` `2` and `MODULE_KIND` `3` on an NXS Camera, the mark a tool knows it by. The `RUN_MS` it paints for an APPLY carries its own apply time. One whose sensor fails at power-up reads FAULT with the errno in `ERROR`. It then takes a RUN commit of its default row. An NXS Camera sits on a connector's own bus, or on an NXS Hub's link behind the link's serializer. There its camera door answers at the link's camera alias, as an NXS Pod's does, `0x33` on link A and `0x35` on link B.

An NXS Camera serves a subset of the camera door, and the table gives each cell one of three words. A `required` cell carries a value a reader acts on, a kernel driver at probe or in a commit, or the tool. A `constant` cell repeats its row, so the camera serves a fixed value the row gives. An `absent` cell is the NXS Pod door's alone, and it reads 0 and ignores writes.

| Cells | Address | Word | What the camera serves |
|---|---|---|---|
| `MAP_ID`, `DOOR` | `0x0000` | required | `0xC4` and `2` from ROM, the identity a driver probes for |
| `STATE`, `ERROR` | `0x0002` | required | The commit engine's state and a FAULT's errno, which every commit reads (§6.4) |
| `FW_VERSION_MAJOR`, `FW_VERSION_MINOR` | `0x0004` | required | Its bitstream version, which the driver's probe line and the tool's description name |
| Reserved | `0x0007` | constant | `0` |
| `APPLY_COUNT`, `FAULT_COUNT` | `0x000A` | required | The commit counts, which the tool reads around each commit. A count that stands still is a commit the camera never took |
| `OUTPUT_COUNT` to `SAMPLE_COUNT` | `0x000C` | absent | `0` |
| `RUN_MS` | `0x0010` | required | The time the commit of the staged rows takes, which a host reads before `COMMIT` and waits out (§6.4) |
| `PARAM_COUNT`, `ROW_CAPACITY` | `0x0012` | required | Its row count from ROM and the capacity its `CELLS` region holds |
| `PERSONALITY_COUNT`, `REGION_COUNT` | `0x0016` | required | `1` and its region count from ROM |
| `MODULE_KIND` | `0x0018` | required | `3` from ROM, the mark the tool knows an NXS Camera by |
| `VM_STATE`, `RUNNER_STATE` | `0x001A` | absent | `0` |
| `STORE_COUNT`, `ACTIVE_SLOT` | `0x001C` | constant | `0`, retired at every door |
| `DESCRIPTOR_EPOCH` | `0x001E` | constant | `0`, since a ROM never changes |
| `FW_VERSION_PATCH` | `0x001F` | required | The third part of its bitstream version |
| `CLICK_ADDR` to `CALIBRATION_EPOCH` | `0x0020` | absent | `0` |
| Reserved | `0x0025` | constant | `0` |
| `RELEASE` | `0x0026` | required | `01 04 00 00` from ROM, the release a driver and the tool check at probe, which the driver's probe line names |
| `DESC_SIZE`, `DESC_PAGE` | `0x002A` | required | The description's bytes from ROM, and the page its window serves |
| `COMMIT` | `0x0030` | required | The commit's apply and discard (§6.4) |
| `PROBE` | `0x0031` | constant | `0`, since a ROM runs no probe |
| The command block | `0x0040` | absent | `0` |
| `REGION_TABLE` | `0x0080` | required | `CELLS`, `DESCRIPTION` and `DEVICE` from ROM |
| `LIVE` | `CELLS` | required | Each row's value in effect, the `MODE` and `STREAM` rows' among them. A `PART` row reads its sensor's part, `1` colour or `2` monochrome, which `describe` prints |
| `MIN` and `MAX` of the exposure and rate rows | `CELLS` | required | The bounds that move, the exposure's with the mode's line and the frame, the rate's with the mode (§6.4) |
| `MIN` and `MAX` of every other row, `STEP` of every row | `CELLS` | constant | The row's own span from its `VALUES` field, or `0` to the count less one by `1` for an enum row |
| `STAGED` | `CELLS` | required | The commit's staging writes (§6.4) |
| The description | `DESCRIPTION` | required | The trailer from ROM. A driver builds its controls from its rows, the tool reads its identity and ports, and the `check` program its law |
| `SERIAL` | `DEVICE` | required | Its own serial, NUL-padded |
| The rest of `DEVICE` | `DEVICE` | absent | `0` |

A cell past `PARAM_COUNT` reads 0 too, and so do the window past `DESC_SIZE` and every reserved span (§4.7). The `check` program prints each of its checks under the word of the cells it proves (§9).

### 6.13 An NXS Module

An NXS Module, a compute module on an NXS Hub's second output, serves the map as an NXS Pod does. It serves the whole map at its NXS Pod door with `MODULE_KIND` `4`, where an NXS Pod reads `1`. It runs its module personality, a loop (§10.1), whose rows are its parameters and whose output rows describe its records. It streams those records through the sample path (§6.3).

A module personality names the model asset it runs by the asset's name and the SHA-256 of its bytes. The assets carry each model under `personalities/models/`, and their `manifest.yaml` lists it with that hash. `nxs personality check` refuses a personality whose model the installed assets do not carry. An NXS Module keeps the model in its model partition, which `nxs compose` writes by the model update (§6.14).

Its ports are its `mezz` connector, its `csi` connector, its `serial` input, its `can` bus, its `usb` output and its `i2c` input (§10.1). `i2c` is a bus of its own that a host masters to reach its map as a device. The `csi` connector takes a camera head's adapter: `csi.csi` a csi input, `csi.i2c` an i2c output, and `csi.reset` and `csi.trigger` gpio outputs. A camera personality binds it. The address `0x36` is reserved for the NXS Module's main door where it answers on an NXS Hub's bus.

The `mezz` connector plugs into the NXS Hub's `mezz` connector and carries `mezz.csi`, a csi input, and `mezz.i2c`, the NXS Hub's bus, an i2c bus. Its `mezz.csi` input takes 2 lanes at 2400 Mbps a lane and captures 2 virtual channels. The parameters `mezz_lanes`, `mezz_rate` and `mezz_vcs` state them, and a connection into it solves against them. They are the NXS Module's own whichever module personality runs on it, and a personality that declares one of them does not load. It reaches a host over the NXS Hub's bus like an NXS Pod, over Cyphal/serial on its serial port, or over Cyphal/CAN. Its `usb` port carries a video stream out.

The node that owns the NXS Hub feeds `mezz.i2c`, and the host's bus then reaches the NXS Module as an NXS Pod. Joined to the NXS Hub's `mezz.i2c` input, `mezz.i2c` masters the NXS Hub's bus instead. So an NXS Module whose `mezz` connector joins the NXS Hub's `mezz` connector owns the NXS Hub. A host on the NXS Hub's `csi` connector then takes the stream alone, by the member line `nxs-hub-cam0.csi.csi: [host.cam0.csi]`. It is passive: it reads the streams and writes no register of the NXS Hub or the NXS Pods.

An NXS Module that owns the NXS Hub runs the port's schedules itself. A SCHEDULE-kind socket holds the port's graph image (§6.5). A module of 32 sockets holds a second graph image in the other. Its IMAGE sockets hold the images the blocks name, the NXS Hub program and the cam personalities. The executor finds each by the name and CRC-32 of its block's `GRAPH_BLOCKS` row (§10.1). The image is composed with no step of the owner.

The port's graph image states the lanes and lane rate of each CSI output of its blocks in its GRAPH\_PORTS record (§10.1). Port A's is the row of `csi.csi`. The executor reads no row, and an image whose record breaks the rules there does not parse.

`ACTIVATE` of a SCHEDULE-kind socket runs its graph image on the NXS Module's executor, the host library's. It starts the root of that socket alone. A root another SCHEDULE-kind socket holds keeps running, so activating socket 9 never stops or restarts the root of socket 2. The main VM parks until a GATE commit of `STREAM` `1` starts it again (§6.2). An `ACTIVATE` while a schedule runs answers `EBUSY`, whichever socket's root it brings up, since `VM_STATE` and `VM_ERROR` hold one verdict. A root that is up does not make the device busy.

`VM_STATE` and `VM_ERROR` follow the graph image the last `ACTIVATE` named. `VM_STATE` reads RUNNING while the schedule runs and IDLE after. `VM_ERROR` then holds its result until the main VM runs again: `0`, or the positive errno of the step that refused (§13). Its socket reads `2`, RUNNING, once a run ended `0`, in the store directory and in `GetDriverInfo`'s `socket_state` (§8.2). The schedule's lines go to the device's log, which a host reads over Cyphal at the floor `uavcan.diagnostic.severity` sets (§8.2). A step of the owner ends the schedule with `ENOTSUP`, since an NXS Module runs no host package.

`RUN_PROGRAM` runs one forced program of a root the NXS Module runs, by its row in that root's `GRAPH_PROGRAMS` (§5). Bit 7 of the argument names the SCHEDULE-kind socket, and bits 6 to 0 the row. The device runs the row's schedule for the row's resource and answers once the run ended. `VM_STATE` and `VM_ERROR` keep the root the last `ACTIVATE` named. Over Cyphal it is the vendor command `RUN_PROGRAM` 0xA012, the same byte in `parameter[0]` (§8.2).

`STATUS` bit 2, `STEADY`, reads `1` while the NXS Module runs steady. Every root it runs ended its bring-up `0`, and the trigger its graph holds was entered. Each camera its capture takes then gave one full second with no frame counted missed. An `ACTIVATE`, a park, a `RUN_PROGRAM`, a resource taken down and a second with a missed frame clear it. An NXS Pod and a 1.3.0 firmware read it `0`. Over Cyphal it is bit 2 of `GetDriverInfo`'s `status_byte` (§8.2).

An NXS Pod has no `SCHEDULE` socket, and its `LOAD` and `SAVE` refuse a schedule image with `ENOTSUP`. `nxs compose` on a machine that reaches the NXS Module uploads the image, runs it and reads the verdict (§9).

An NXS Module takes one camera at each camera door it serves, so one cam personality runs at a door. The 1.4 tool updates no NXS Module's firmware, and refuses a push to one in one line (§7.1).

### 6.14 Model update

An NXS Module's model partition holds one model, the asset its module personality names. The `FILE` cells name that model by its name and the SHA-256 of its bytes. They read zeros on a device with no model partition, an NXS Pod among them. The update is a session on the firmware chunk cells, in the shape of the firmware update (§7.3). It ends with the device hashing the partition against the model the host staged.

1. Read `SESSION`. A value other than `0` names a live session. Release it with `CMD = SESSION_ABORT` or try later.
2. Write the model's record to `FILE`, the 64 bytes in one write.

   The name takes the first 32 bytes, NUL-padded, and the SHA-256 the other 32. The write arms `CMD_ERROR` with pending, so poll it out. `0` stages the model. `ENOTSUP` means the device has no model partition, and `EBUSY` that another session holds it. A write short of the 64 bytes stages nothing.
3. Write `CMD = FILE_BEGIN` and poll `CMD_ERROR` out of pending, straight through the erase.

   `0` opens the session with `DFU_PHASE` READY and `SESSION` at `4`. The `FILE` cells read zeros from here, since the erase leaves the partition with no model. `DFU_PHASE` ERROR with the errno in `CMD_ERROR` means the erase failed.
4. Write the model as chunks to `DFU_CHUNK`, paced on `DFU_ACK`, as §7.3 step 4 writes an image.

   A chunk past the partition's capacity is refused `ENOSPC` and latches `DFU_PHASE` ERROR. A chunk ahead of the cursor is refused `EINVAL` the same way. Release the session with `SESSION_ABORT` then.
5. Write `CMD = FILE_FINISH` and poll `CMD_ERROR` out of pending.

   The device closes the session and hashes the bytes the session wrote. `0` means they hash to the staged SHA-256, and `FILE` then names the model. `EIO` means they do not, and `FILE` reads zeros. `ENOENT` means no session was open.
6. To abort a session, write `CMD = SESSION_ABORT`. The partition then holds no model, and `FILE` reads zeros.

An NXS Module of 32 sockets also takes a file into a FILE socket, 16 to 31, by the same session. `CMD_ARG` with `FILE_BEGIN` names the socket, and `0` there names the model partition. The device serves a ceiling row `file_<n>_max` in bytes for each FILE socket n that takes a file. A socket with no row takes none. `FILE_BEGIN` refuses such a socket with `ENOENT`.

A chunk past the socket's ceiling is refused `EFBIG` and latches `DFU_PHASE` ERROR. The SHA-256 the finish checks is the carrier's integrity check. A held finish names the file in the socket's directory entry. Its `STORE_CRC` cell then serves the CRC-32 of the bytes that landed (§6.5). The socket reads EMPTY from `FILE_BEGIN` on, and after a refused finish.

Over Cyphal the vendor command `LOAD_TO_SOCKET`, 0xA011, loads a file into a FILE socket (§8.2). `parameter[0]` names the socket and the bytes after it the path the device pulls through `uavcan.file.Read`. The pull's verdict is the commit, and no `SAVE` follows. A socket with no sink answers `ENOENT`, and the first chunk past its ceiling ends the pull with `EFBIG`. The sink checks the file's head and refuses a file of another kind with `EINVAL`. A host reads the socket's `file_<n>_max` before either load and sends no file past it.

The path may end in a NUL and the file's SHA-256, 32 bytes. The finish holds the bytes to that digest, as `FILE_FINISH` does, and answers `EIO` for another. The socket then serves no CRC-32 of its own. A command with no NUL carries no digest and loads unchecked, and a digest of another length is refused with `EINVAL`.

Each read's transfer CRC, the file's end and the digest are the Cyphal carrier's integrity check. On either carrier the device checks the length against `file_<n>_max` as the bytes land. It serves the CRC-32 of what landed and no length, since the host knows the length it sent. The host holds the expected CRC-32. After the finish or the pull's verdict it compares the socket's served CRC-32, `STORE_CRC` or `GetDriverInfo`'s `socket_crc`, with the CRC-32 of the bytes it sent. A difference is a failed load.

Another host reclaims a session whose host has been silent for 5 s (§7.5). The device drops a silent model session by itself after 15 s, as it drops a firmware update's. The model and its cells survive a reset. The model partition's update runs over I²C alone. `nxs compose` runs it for each NXS Pod whose module personality names a model, where the NXS Pod's partition holds another (§9).

### 6.15 The port Context

A port's Context is the running state of its graph. It says which resources are up, which are down, and how the last bring-up ended. It also holds what each block's status program read last.

The library writes it, under the port's bus lock. The executor writes it after every bring-up, run and tick, and parks the resource of a program its own block refuses. A write that cannot take the bus's lock within its wait is not made, and the owner's log says so. The status programs write their blocks' slices. The owner sets the verdict through `nxs_port_mark` and parks resources through `nxs_port_park`.

The record therefore has one writer at a time, the one that holds the bus's lock. Each write reads the record the store keeps and writes over it what that writer changed: slices, policy entries, down and parked resources, verdict.

The owner keeps it. A Linux host keeps it as a file in its state directory, which `nxs describe` and `nxsd` read. An NXS Module that owns its port keeps it in RAM, and its `CONTEXT` cells read 0.

Beside the Context the library keeps each block's record, the bytes a runner library keeps between calls (§9.2). A Linux host keeps one file per block on a tmpfs, which a reboot clears. That is `/dev/shm/aliensense-cam/record` on a provisioned host, else `$XDG_RUNTIME_DIR/nxs/record`. An NXS Module keeps the records in RAM.

On a Linux host the library opens the Context's directory and the records' without following a link. It trusts a directory that others cannot write and that root or the process's user owns. Where `/var/lib/aliensense/cam` stands it also trusts one in the group of `/var/lib/aliensense`, while root or the user owns that root, which others cannot write. It refuses every other directory with a log line.

A Context in a refused directory reads fresh and is not kept. There `nxs_port_mark`, `nxs_port_park`, `nxs_port_unpark` and a record call answer `-ENOTDIR` for a directory that is a link or no directory. They answer `-EPERM` for one another user owns or others can write. A record call answers `-ELOOP` for a link at the record's name. A read answers `-EBADMSG` for a file of another length or one that is no regular file.

The bus lock's files, `cam-i2c.lock` and `cam-<device>.lock`, sit at the top of the state directory. The library opens that directory as it opens the Context's, and each lock file in it without following a link. It creates a missing lock file and keeps one in place, which other programs hold. `nxs_bus_lock` answers `-ENOTDIR` and `-EPERM` for a refused directory, as the calls above do. It answers `-ELOOP` for a link at a lock file's name and `-EPERM` for a lock file that is no regular file.

A lock file with more than one name is refused with `-EPERM` too, and its mode stays as it is. The `nxs` tool opens its own lock files in the state store the same way.

The library writes each file to a new temporary file and renames it into place. A reader therefore sees the whole file or the one before.

The record is 2048 bytes. The `ContextField` head of 64 bytes comes first, then 32 slices of 32 bytes, `ContextSliceField`, one per block index. Then come 32 policy entries of 16 bytes, `ContextPolicyField`. The 448 bytes past them are reserved and read 0, and the CRC covers them. A reader takes a record of any other length as no record.

The head carries the magic 0x4358534E, the bytes `NSXC` in record order, the port's name and a write counter. It carries the verdict, the owner's monotonic clock at the verdict, the owner's boot id and a CRC-32 over the whole record. Its `RELEASE`, four bytes at offset 56, names the release that wrote the record, as the map's cell does (§2). A record of another MAJOR.MINOR reads fresh.

The head's `COUNT` is the slices in use, the image's highest block index plus one. Its `IMAGE_CRC` is the CRC-32 of the graph image the last bring-up ran, 0 before one this boot.

The head's `DOWN` carries a bit per row of the image's GRAPH\_RESOURCES: the resources the executor took down. A failed step of the resource in a bring-up takes it down, and so does its readiness value reading clear. A program on the rise of its readiness that ends 0 brings it up. A resource's state is that bit and its readiness value, a row of its block's slice (§10.1).

The head's `PARKED`, byte 4, carries a bit per row of GRAPH\_RESOURCES too. The owner, a refusal or a join's count parks a resource. A parked resource reads down. The executor's tick reads its blocks while its readiness reads set. It runs no program for it, its join on its readiness's rise among them, and the port's other resources run on.

A bring-up keeps the bits, skips a parked resource's steps and comes up on the others, until the owner ends the park. The tick ends a park by the count when the readiness falls and then rises, and so does a status pass whatever the verdict. A park by the count also ends where a block fails two status reads in a row and a block that read `SILENT` answers. The pass that reads that answer with the readiness set ends the park, and the resource's join comes due after its debounce. A bring-up on the Context's image keeps a park by the count, its standing and the slices of its blocks.

The answer buys one round of joins. A park that lands at the end of that round is spent, and no answer ends it. Its line reads `<resource>: parked again after an answer`. The park's end at an answer reads `<resource>: unparked, <block> answered`, and at a fall and rise `<resource>: unparked, its readiness fell and rose`.

A resource is parked by its count while its `PARKED` bit is set and its join entry's `FAILS` stands at the join row's nonzero `FAILS`. The entry's `VALUE` then says where the park stands:

| `VALUE` | Standing | What ends the park |
|---|---|---|
| 0 | the readiness read clear | the readiness's next reading set |
| 1 | on a silence: a block failed two status reads in a row | the answer of a block that read `SILENT`, and the ends of 2 |
| 2 | spent: an answer bought the round of joins that parked the resource | the readiness's fall and rise, the owner's UP and a new image |
| 3 | quiet: no silence is confirmed | the ends of 2. A confirmed silence moves the park to 1 |
| `0x100` + b | block b answered | the readiness's next reading set, in the pass that read the answer where that pass completes |

Any other `VALUE` reads as 2. A park lands at 3, or at 2 where an answer bought the joins that parked it. While the resource is not parked, bit 0 of `VALUE` is the last sample of its readiness. `0x200` marks the joins since its last park ended as a round an answer bought. A join or a bring-up that brings the resource up takes the mark off. So do a fall of its readiness, an UP that names the resource and the owner's `nxs_port_unpark`.

The joins of a resource parked by its count are bounded by events. Take a join or a bring-up that brings the resource up, its readiness's fall and rise, the owner's UP and a new image. The owner's `nxs_port_unpark` of the resource is one more. Between two of them in a row the resource takes at most twice its join row's `FAILS` in joins, 6 on an NXS Hub's link.

A witness or due program whose own block ends it `-NXS_EREFUSED` parks its resource, as `nxs_port_park` parks it. Its line reads `<resource>: parked, <block> <program> refused: <reason>`. A bring-up step that refuses takes its resource down and parks nothing.

A configure whose probe reads MISMATCH ends `-NXS_EREFUSED` with the part in its reason, `<block>: the head is another part than <personality>`. The camera runner ends a bare head's configure so, and the NXS Pod's runner an NXS Pod's. So a head of another part parks its link under a witness or due program, and takes it down in a bring-up.

The verdicts are `UP` and `DEGRADED`, every resource up or the port running with one down. `REFUSED` names a bring-up that stopped, or a tick that took the last resource down. `REBOOT` names a step of the owner that takes effect at the next boot, and `PARKED` a port the owner parked. The executor's tick keeps a running port `UP` while `DOWN` is 0 and `DEGRADED` while a resource is up. A tick that takes the last resource down, parked ones counted, reads `REFUSED`. A refused port ticks nothing and waits for the owner's next bring-up.

Slice `i` is the block of index `i` in the image's GRAPH\_BLOCKS. A slice carries `AT`, the read's time in milliseconds after the head's `AT`, and its `STATE`. `NONE` means no status program read the block, `READ` that the values are its last read and `SILENT` that the block did not answer. `VALUES` holds the block's values in its VALUES record's order, each its width in bits, packed from bit 0 of the first byte up.

`COUNT` says how many of the block's values the slice holds, from the first, as many as fit its 24 bytes. A reader takes no value past them, and a slice that is not `READ` holds none. The solver refuses a program that watches a value past them, and a resource whose readiness lies there. A camera door read by an owner that does not hold its personality holds its `state` and `probe` alone, `COUNT` 2.

A `vm` block's values are its program's VALUES record, the NXS Hub's and a serializer's among them. An NXS Pod's are its own trailer's VALUES record, `alive` and `probe`, read at its NXS Pod door. A camera door's slice holds the door's `state` and `probe`, the `STATE` and `PROBE` cells, 8 bits wide each. Each row its personality's VALUES record names follows, each the row's `LIVE` cell. A status program starts from the values its slice holds, so a value it counts runs on across reads.

A verdict moves the head's `AT` and starts over every slice read before it. The slices of a resource parked by its count stand as last read, a readiness holder's aside. The owner's `nxs_port_mark` is the one verdict that starts those over too.

The served copy at `CONTEXT` is the head and the first two slices, 128 bytes.

A policy entry follows one witness program of the image that watches a value, by its row in GRAPH\_PROGRAMS (§10.1). It holds the value at the last sample, the clock at the value's last edge and the runs since that edge.

Its `HELD` flag says the value holds past its edge. `DUE` marks a program the executor leaves to the owner's port look, since it holds the port or the bus. `ESCALATED` on a row says its escalation came due, and on the escalated program's entry that an escalation made it due. No other escalation makes that program due until a resource it escalated for comes up. A bring-up clears `HELD`, `DUE` and the runs, and keeps the last edge, `ESCALATED` and `FAILS`.

A resource row carries `REQUIRED` when the declaration pins the camera node as required. A failed step of a required resource refuses the bring-up. A failed step of a resource without the pin takes that resource down and leaves the port `DEGRADED`. The schedules skip its later steps while the other resources come up. A port with every resource down is refused.

The NXS Hub's resources are its GMSL ports, `gmsl.A` and `gmsl.B`. Each one's readiness is the NXS Hub's `gmsl.A.locked` or `gmsl.B.locked` value. The `status` schedule reads it with the NXS Hub's `video` and `fed` values for each link.

`nxs_port_status` runs every block's status program once under one hold of the bus. A `vm` block runs the program GRAPH\_PROGRAMS runs on every tick, and any other block its runner's read. A block whose resource is down and reads not ready is out of reach, and its slice reads `NONE`. A block whose program fails reads `SILENT`, and the call names the first.

The executor's tick, `nxs_port_tick`, reads every block in reach as `nxs_port_status` does. A resource whose readiness reads clear while it is up is taken down at once. Then each witness program of GRAPH\_PROGRAMS samples its watched value and runs when its event holds (§10.1).

`nxsd` reads a running port twice a second, in a pass of its port's root. The pass reads every block in reach as `nxs_port_status` does, and copies each value connection as the tick does. Where a slice changed state or fell silent, or a program is due, the tick's work runs on that reading in the same step. A pass with no such cause runs no program, takes no resource down and logs no line. It writes the Context before it returns where a watched value moved.

A block's counts program, its `EVENT` 5, runs in each pass, after the block's `status` program. Its registers latch or count until the read, so no count is lost.

A program runs once its value has held past its edge for the debounce, then after each further debounce, up to its limit. A program with no limit runs one debounce apart for as long as the value holds. The value going back allows the runs again. A second edge inside the debounce makes the row's `ESCALATE` program due, once until the value goes back.

An escalation to a program that holds the port waits while a resource other than the row's is up. A program that holds its resource alone runs for that resource, the resource's down mark aside. One that holds the port or the bus is left `DUE` in its policy entry, and the owner's port look runs it. A status read follows a run, so the slices hold what it left.

Each time the executor takes a resource down, the programs that watch its readiness see a fall. The NXS Hub's `recover` watches its link's readiness by two rows. One runs once at each fall. The other runs once more after 60 s down. The program counts its run in the NXS Hub's slice and puts the link to listen at the serializer's strap defaults.

The NXS Hub's `relisten` runs every 15 s while the link stays down and another link of the port is up, with no limit. It puts the link to listen at the strap defaults and fires the link's one-shot. Where the link does not lock there, it takes the link to 12 Gbps and fires the one-shot again. A serializer powered over the coax returns at its straps and locks at the first. One whose NXS Pod keeps its own power holds 12 Gbps and locks at the second. Each step writes the link's own bits, so the other link streams on.

On a port with no link up `relisten` does not run, and `nxs up <port>` brings the links up.

A second fall inside that minute makes the NXS Hub's `reset` due once no other link is up. While another link runs, the link's own join works it alone.

Where the image stages `pair_same` 1 and the other link reads locked, the NXS Hub's `recover` also feeds the link's pipe from that link's stream. The solver stages `pair_same` 1 on a pair of one kind for a host whose capture session needs the stand-in, a Jetson. The link's `fed` value in the NXS Hub's slice reads set while that routing stands and the other link locks.

The NXS Hub's `join` watches its link's readiness for a rise, with a debounce of 5 s and one run. A down link that locks again joins 5 s after the rise: the link's steps of the `join` schedule and the untagged ones run. The live links stream through the join. A join that ends 0 brings the link up. A join that fails takes it down again, a fall that runs its recovery, and its next rise joins it again.

A failed join's line names the step and the errno. The executor counts a resource's failed joins in a row in its join's policy entry, `FAILS`, whatever the step and the errno. It parks the resource at the count the join row states in its own `FAILS`, 3 for the NXS Hub, by the head's `PARKED` above.

Nothing joins a parked link again until an event, never a timer. The events are its lock falling and rising, a new generation `nxs compose` hands `nxsd`, the NXS Hub's return, `nxs up <port>` and `nxs up <port>/<link>`. A block of the link, such as its NXS Pod, that misses two status reads in a row and then answers is one more. That answer ends the park and buys one round of three joins. One missed read starts no join.

A parked link whose NXS Pod answers throughout, or stays silent, stays parked while its lock holds. No reading then says a fourth join would end otherwise, and each join writes to the NXS Hub that carries the live link. A link whose bought round fails too stays parked when its NXS Pod answers again, until one of the events above.

`at` is the owner's monotonic clock, which restarts at each boot. A record whose boot id is not the running boot's is stale. The owner opens a fresh record in its place, and a tick refuses a stale one with `ESTALE`. A tick and a schedule run refuse the record of a port that is up on another image the same way. Its slices and its policy rows are that image's. An NXS Module carries no boot id, and its record lives in RAM for one boot.

### 6.16 The description of a device's outputs

A device that sends streams of its own describes them in output rows. A row is 32 bytes, little-endian, and a device describes 16 outputs at most. The rows are the same bytes on every carrier that serves them. A row whose `door` reads `0` holds no output, so a span that reads 0 describes none. A host reads no other byte of such a row. The tool computes the ranges of the composed graph, and the device serves the bytes.

| Byte | Field | Width | Content |
|---|---|---|---|
| 0 | `door` | u8 | `0` no row, `1` a CSI-2 output through the NXS Hub, `2` a USB video function, `3` a record stream, `4` a bytes port |
| 1 | `index` | u8 | A CSI row's virtual channel, a USB function's number, a record stream's source, a bytes port's number |
| 2 | `payload` | u8 | `0` camera frames, `1` a picture the device made, `2` boxes, `3` a depth picture, `4` opaque bytes. `5` is reserved for a pose stream |
| 3 | `format` | u8 | A CSI row's CSI-2 data type, a USB video row's `nxs_frame_format` (§9.2). `0` on a records row and a bytes row, whose `payload` says what they carry |
| 4 | `source` | u8 | The link the stream comes from, `0` the first, `0xFF` none |
| 5 | `phase` | u8 | A RAW stream's Bayer order, `0` RGGB to `3` BGGR, `0xFF` none |
| 6 | `width` | u16 | A picture's pixels a line, a record's bytes on a records row, else `0` |
| 8 | `height` | u16 | A picture's lines, else `0` |
| 10 | `rate_min_mfps` | u32 | The lowest rate, in thousandths of a frame or a record a second |
| 14 | `rate_max_mfps` | u32 | The highest rate, in the same unit |
| 18 | `lanes` | u8 | A CSI row's lanes, else `0` |
| 19 | `bits` | u8 | A CSI row's bits a sample, else `0` |
| 20 | `rate_mbps` | u16 | A CSI row's rate of a lane in Mbps, else `0` |
| 22 | reserved | 10 | `0` |

On Cyphal the rows are the read-only registers `aliensense.nxs.outputs.<k>`, 8 rows a register, so two registers hold 16 rows (§8.2.6). Beside them a device serves three more read-only registers. `aliensense.nxs.generation` holds 16 bytes, the first 16 of the SHA-256 the tool computes over the generation the description belongs to. `aliensense.nxs.declaration.<k>` holds the declaration the device keeps in 256 pages of 256 bytes at most, 65,536 bytes, and a short page is the last. `aliensense.nxs.calibration.stereo` holds the device's stereo calibration, 256 bytes.

A device that states itself in its own image serves it as `aliensense.nxs.block.<k>`, 128 pages of 256 bytes at most. That image is a schedule image whose `BUILT_IN` records hold the device's built-in blocks (§10.1). A device with no description serves none of the registers, and `uavcan.register.List` names none.

An NXS Module keeps its description in one file on `FILE_3`, socket 19, of 131072 bytes at most. The file holds the 16 bytes of the generation, a u16 LE row count and a u16 reserved. The output rows follow, then the declaration to the file's end. A module that holds no such file has no description.

The list names the outputs registers, the generation and the stereo calibration. Each declaration page the device holds follows, then each page of its own image. It is the authority on which registers exist. A part the device does not hold has no register, the generation among them. A reader takes the declaration's pages from the list, and the last page may be short.

A reader brackets its page reads with `aliensense.nxs.generation` and keeps the pages it read between two equal reads of it. With no generation, or one that is not 16 bytes, the outputs and declaration registers stay listed and each answers the empty value. The stereo calibration and the device's own image are still served. A reader reads the device's own image with no bracket, since it does not change while the device runs. A listed register that answers the empty value is a failed read. The registers are read-only, so a write changes nothing and the answer carries the register's bytes.

A host's camera connector can take the CSI-2 output of a device that describes it: an NXS Hub whose bus the device's own module masters. The declaration draws the cable into the connector and nothing behind the NXS Hub. `nxs compose` reads the device's rows and its generation over the first Cyphal link of the device that answers, and the generation keeps both.

`nxs generate` seeds such a device from the same rows. It reads them from each NXS device that beats on a USB serial port, at the node-ID it beats at, before it scans any connector. A device that serves rows of a camera's stream is seeded with its NXS Hub and the cable, its `node_id` pinned at that node-ID. The cable goes into the connector the command line names, else the one the declaration already joins to the device. Else it goes into the one connector whose rows take the rows' lanes, lane rate and virtual channels and where the declaration names nothing.

Two such connectors are refused in one line that names `nxs generate <connector>` for each, and nothing is scanned. A word that names no connector of the host is refused before any device is read. Its one line names the host's connectors, and `nxs describe <host>` follows it.

A kept declaration that lacks the device is not written, and one line names the device, its connector and `nxs compose`. Where every connector holds what the declaration names, or no free one takes the rows, the line names the reason instead of a connector. The run then scans the declared connectors, writes `hardware.yaml` and ends 0. A seed is refused on that reason, as is a named connector that does not take the device.

The refusal's next step is `declare it in <path>, then nxs compose` for a connector that holds a declared node. Rows no connector takes name `nxs describe <type>` of the device. A device that serves no rows seeds no camera port, and one line says so. So does one on a USB serial port the host package offers no port for.

`nxs compose` reads such a device and sends it nothing. It runs the graph it stores, which the declaration does not hold. No command opens the bus of the connector whose NXS Hub the device's module masters, and the scan reads nothing there.

Each CSI row of camera frames is one stream of the connector, at the row's virtual channel, size, bits and Bayer order. The tool refuses a row whose lanes or lane rate the cable does not run, in one line. It refuses a stream the connector's rows do not take the same way. A holder at its start refuses the port where the device answers with another generation than the port was composed at.

On I²C the same rows are the map's `OUTPUTS` region ([NXS Device Interface](../nxs-device-interface/)). The map carries one record stream, and the held personality says which records it carries. A depth picture rides a USB video function and never I²C, so a host reads depth results over USB. The declaration's bytes are not served on I²C.

A device writes a frame marker into each frame of a video output. It sits in a JPEG frame's comment segment after SOI and in one row after a depth picture's last row. The output's row states the picture's size, and the device sends one row more for the marker. A host matches a frame to the device's records by the marker's time and number. The marker is 32 bytes, little-endian:

| Byte | Field | Width | Content |
|---|---|---|---|
| 0 | `magic` | u32 | `0x4653584E`, the bytes `NXSF` |
| 4 | `version` | u8 | `1` |
| 5 | `output` | u8 | The index of the frame's row in the device's output rows |
| 6 | `flags` | u8 | Bit 0 set when `time_us` is the exposure's middle, the other bits `0` |
| 7 | reserved | 1 | `0` |
| 8 | `frame` | u32 | The camera's frame number. A depth picture carries the number of the frame it was made from |
| 12 | `exposure_us` | u32 | The exposure in microseconds |
| 16 | `time_us` | u64 | The frame's time in microseconds, on the clock the device stamps its records with. A depth picture carries its source frame's time |
| 24 | reserved | 4 | `0` |
| 28 | `crc` | u32 | The CRC-32 of bytes 0 to 27 |

A reader refuses a marker of another magic, another version or a wrong CRC-32. It also refuses one whose reserved bytes or other flag bits read other than `0`, so it ignores no byte it cannot check.

## 7. Firmware update

### 7.1 Model

The device keeps two firmware slots (A/B). An update stages the new image into the update slot. `DFU_FINISH` checks that the staged bytes form a complete MCUboot image, marks the swap pending, and reboots. The new image boots in a probationary TEST state and self-confirms after 1 s of healthy main-loop execution with the host link initialised. That is the default build, and the window is a build option (§7.2). An image that faults, hangs (3 s hardware watchdog), or otherwise fails to confirm is automatically reverted on the next reset.

The previous firmware then returns without host intervention. The application arms the watchdog at 3 s. The bootloader re-arms it on a 30 s window and feeds it during the swap and in recovery. A hang anywhere in the update therefore resets the device instead of leaving it stuck. A power loss mid-swap resumes or reverts cleanly, and no sequence in this section can brick the device.

```d2 title="The firmware update over I²C, from the claim to the confirmed image"
# The firmware update over I²C (Interface Description §7.1, §7.3): the staged
# image, the acknowledged chunks placed by their offsets, the reboot into the
# swap and the confirm.

vars: {
  d2-config: {
    layout-engine: elk
    theme-id: 0
  }
}

shape: sequence_diagram

host: Host
pod: NXS Pod (application)
boot: MCUboot

check: "1. Check for a live session" {
  host <- pod: "read SESSION: 0 (else SESSION_ABORT, or try later)"
}

begin: "2. Open the session" {
  host -> pod: "write CMD = DFU_BEGIN"
  pod -> pod: "erase the staging slot (2.69 s at worst, clock stretched)"
  host -> host: "send nothing for 4096 ms, then read every 32 ms"
  host <- pod: "CMD_ERROR: 0, DFU_PHASE: READY, SESSION: 2 (or EBUSY)"
}

chunks: "3. Push the image, chunk k: a u32 offset and up to 128 bytes" {
  host -> pod: "write DFU_CHUNK (chunk k)"
  host <- pod: "DFU_ACK: (k + 1) mod 256 (still k: resend the same bytes)"
}

finish: "4. Finish" {
  host -> pod: "write CMD = DFU_FINISH"
  pod -> pod: "check the staged MCUboot image, arm the swap"
  host <- pod: "DFU_PHASE: FINISHING, then the reset drops the bus (ERROR: errno in CMD_ERROR, then SESSION_ABORT)"
}

swap: "5. Reboot and confirm" {
  pod -> boot: "reset"
  boot -> pod: "swap, boot the new image in the TEST state"
  pod -> pod: "self-confirm after 1 s of healthy execution, or CONFIRM_FW from the host"
  boot -> pod: "unconfirmed at the next reset: swap the previous image back"
}
```

Firmware images are signed, and the bootloader only swaps to an image whose signature verifies. That is build-gated, and development builds may run unsigned.

While a session is open the device halts sensor sampling and refuses the VM-control claim to any other transport (§7.5). A command from another transport is silently dropped and must be retried. Sampling resumes after an abort, after the reboot that ends a successful update, or once the claim is released (§7.5).

The 1.4 tool updates the firmware of an NXS Pod alone. The update slot's capacity, 221,184 bytes (§12), and the firmware the tool requires (§2) are an NXS Pod's. `nxs <node> run firmware` and `nxs_device_push_firmware` refuse a device whose `MODULE_KIND` reads 4, an NXS Module. The call ends `-NXS_EREFUSED` and the tool prints one line, before a byte reaches the device.

### 7.2 Update over Cyphal (file pull)

Over Cyphal the device is the *client*. A host command names a path, and the device pulls the image from a file server with standard `uavcan.file.Read` (fixed port 408) requests. The host serves the file, and it issues no per-chunk writes. The same pull engine delivers both a firmware image and a personality image. Only the trigger, the server selection, and the completion action differ.

#### Trigger and server selection

| Trigger | Image | Sink | File server |
|---|---|---|---|
| `ExecuteCommand` `BEGIN_SOFTWARE_UPDATE` (65533) | firmware | DFU slot | the commanding node (request's source node-ID) |
| `ExecuteCommand` `LOAD_FROM_FILE` (`0xA000`) | personality (NXS) | staging buffer | `aliensense.nxs.file_server_id` register if non-zero, else the commanding node |

Both commands carry the server-side path in the ExecuteCommand `parameter` field (`uavcan.file.Path`, ≤ 255 bytes). For `BEGIN_SOFTWARE_UPDATE` the server is always the node that sent the command, the contract `yakut --update-software` relies on. For `LOAD_FROM_FILE` the server defaults to the commanding node so a single-node tool works with no configuration. Writing a non-zero node-ID to `aliensense.nxs.file_server_id` (natural16, range 0–127) redirects the personality pull to a dedicated server. A value of 0 (the default) selects the commanding-node fallback. The resolved server must be a valid node-ID (0–127).

A fallback to an anonymous or out-of-range commanding node is rejected with `STATUS_FAILURE` rather than issuing a Read to a bad node. Such a fallback is possible on the serial link, where a service request is not gated to a valid source node-ID.

The ExecuteCommand reply is sent before the pull does any work. A trigger that starts a pull returns `STATUS_SUCCESS` (0) immediately, and the transfer then proceeds in the background on the device. Pull progress and failure are observed through the node Heartbeat and the `aliensense.nxs.cmd_error` register, not through the ExecuteCommand reply. The Heartbeat mode is `SOFTWARE_UPDATE` while a firmware pull is active, and a personality pull keeps `OPERATIONAL` (see §7.1's session model). While a pull is live that register carries the pull's `CMD_ERR_PENDING` sentinel. A store, `COMMAND_STORE_PERSISTENT_STATES`, `CONFIRM_FW`, calibration command, or second pull trigger from any link is therefore refused in its reply (`STATUS_FAILURE`) and leaves the register untouched.

#### Pull loop

The device requests the file as offset-addressed chunks of at most 256 bytes (the `uavcan.primitive.Unstructured` array capacity that carries `uavcan.file.Read.Response.data`). Exactly one Read is in flight at a time.

On each in-order response the chunk is written to the sink at the request's offset. The offset advances by the byte count returned, and the next Read is issued at the new offset. A response whose `data` array is shorter than 256 bytes marks end-of-file: the device commits the sink and the pull ends. A full 256-byte response is never the last chunk. A file that is an exact multiple of 256 bytes terminates with a final zero-length read.

Chunks are required to arrive strictly in ascending order. A write whose offset does not equal the running received-byte count is refused rather than assembled into a holed image, which fails the pull.

#### Timing and retry

| Parameter | Value |
|---|---|
| Read timeout | 1 s (checked continuously by the device, so a retry lands about 1 s after the Read) |
| Max retries per offset | 5 |

If no matching response arrives within 1 s of issuing a Read, the device re-issues the Read at the **same** offset. A `uavcan.file.Read` at a given offset is idempotent, so a lost request or a lost response recovers without disturbing the sink or the host-side server. The retry counter resets to zero each time a chunk lands and advances the offset. Six consecutive timeouts at one offset (the initial Read plus five retries) exhaust the budget and abort the pull. With a dead server that is about 6 s after the last response.

#### Failure conditions

Any of the following fails the pull. On failure the sink is aborted (the staged image is discarded) and the internal state becomes `FAILED`. The device resumes sensor sampling. None of these conditions reboots the device or alters the running firmware/personality.

| Condition | Cause |
|---|---|
| Path too long | command `parameter` exceeds 255 bytes (`-ENAMETOOLONG`) |
| Sink rejected the open | firmware/personality staging declined `begin` (staging unavailable, for example an update already in progress) |
| Request TX failed | the Read could not be enqueued or sent on the transport |
| Server Read error | the response's `error` field is non-zero (path not found, I/O error, …) |
| Malformed response | the `uavcan.file.Read.Response` failed to deserialize |
| Write failed | the sink rejected a chunk (flash program error, out-of-order offset, overflow) |
| No response | the retry budget for one offset was exhausted |

#### Completion

The completion action is fixed by which trigger started the pull:

* **Firmware** (`BEGIN_SOFTWARE_UPDATE`): end-of-file checks that the staged bytes are a complete MCUboot image and arms the MCUboot swap, so the staged image becomes swap-pending. The device then reboots into §7.1's probationary TEST flow. The reboot arrives seconds after the ExecuteCommand reply has drained, so it is not observable as a failed command. A file that is not an MCUboot image, a raw `zephyr.bin`, resolves `aliensense.nxs.cmd_error` to `ENOEXEC` (8). One that ends before the length its header declares resolves to `ENODATA` (61). Neither reboots.
* **Personality** (`LOAD_FROM_FILE`): end-of-file loads the assembled NXS personality. The personality structure is activated but **not** started, and the device does not reboot. Starting it is a separate `RUN` (`0xA001`) command (§6), mirroring the upload-then-run split of the I²C personality path.

#### One pull at a time

The device holds the state of a single transfer. A second provisioning trigger, firmware or personality, received while a pull is active is rejected with `STATUS_FAILURE` (1) and leaves the in-flight pull untouched. The host waits for the active pull to finish (Heartbeat mode returns to `OPERATIONAL`) before starting another.

#### No image-size ceiling

The pull places no upper bound on image length. The service transfer-ID that tags each Read is 5 bits on Cyphal/CAN (wraps every 32 transfers, ~8 KiB). It is an 8-bit counter on Cyphal/serial (wraps every 256 transfers, ~64 KiB). The device matches each response against the in-flight request modulo that field, so a pull continues correctly across every wrap.

The only size limit is the capacity of the update slot (221,184 bytes, §12) or the personality staging buffer. The pull opens the sink with the total size unknown, so an oversize image is not declined at `begin`. It fails at the first write past the capacity, aborting the pull.

#### Confirming the image

After the swap the new image runs in MCUboot's TEST state. Unless something confirms it before the next reset, MCUboot swaps the previous image back. The image confirms itself once its main loop has run for the self-confirm window with its host link initialised. The window is a build option, 1 s on the default build. A supervised build sets a long window, and the host confirms explicitly with `CONFIRM_FW` once it has validated the image end to end. The command is I²C `Cmd` 9, Cyphal ExecuteCommand `0xA00E`, or `nxs <nxs-pod> run confirm`.

The window is the safety net for a host that never confirms, and a window of `0` removes it, leaving `CONFIRM_FW` as the only confirmation. `CONFIRM_FW` is idempotent and harmless on the default build. Over I²C it is refused `EBUSY` while an update session or an on-device procedure holds the device (§5).

### 7.3 Update over I²C

A host holds the bus's lock (§6.15) from the push's first transaction until the device answers again after its reboot. A transaction or a schedule's step of another program waits up to 10 s for the lock and never reaches the device. A waiter whose wait ends before the push does gets `EBUSY`, and a step names `another program holds the bus`. A root's status pass or period's pass then reads nothing and counts no silence (§9.2).

Before `DFU_BEGIN` the host commits the sampling and the camera personalities' `STREAM` rows to 0 where they read 1 (§6.4). A park that fails partway, or a push that fails before the device takes `DFU_FINISH`, starts the sampling personality's stream again. A park the device refuses ends the push before `DFU_BEGIN`, and the library's refusal reads `the NXS Pod refused the park before the push: <reason>`. After the finish the reboot resets the streams. A begin whose verdict stays pending past 8192 ms is released with `SESSION_ABORT`.

1. Read `SESSION`. A value other than `0` names a live session. Release it deliberately with `CMD = SESSION_ABORT` or try later. A cut push sends no abort. The library refuses the next push `EBUSY` until the device drops the session, or until a deliberate `SESSION_ABORT` releases it.
2. Write `CMD = DFU_BEGIN`. An accepted begin bulk-erases the staging slot first, 2.69 s at worst. The device stretches the clock on every byte of a transaction until the erase ends. Such a transaction can outlast the host controller's timeout and leave the bus held. Send nothing to the device for 4096 ms after the write.

   After that wait, read `CMD_ERROR` every 32 ms until it leaves pending. A NAK reads as pending. The verdict lands after the erase: `0` with `DFU_PHASE` already READY and `SESSION` at `2`. `EBUSY` means an upload, a model update or a procedure holds the device. A `DFU_BEGIN` over an open firmware session drops it and begins anew: a cut push restarts without a release.
3. `DFU_PHASE` reads ERROR instead: the erase failed. Read `CMD_ERROR`, abort.
4. For each chunk k = 0, 1, 2 …: write the chunk's u32 offset and up to 128 image bytes to `DFU_CHUNK`. Poll `DFU_ACK` until it reads (k+1) mod 256. Exactly one chunk may be in flight, and the counter is the acknowledgement. If the counter stalls past a timeout, re-read it. Still k means the device dropped the chunk, so resend the same bytes, and k+1 means it landed.

   The device takes a chunk at its cursor, and a resend of the last chunk lands as a no-op, so a lost acknowledgement costs nothing. A chunk ahead of the cursor is refused `EINVAL`, since the staging flash is written in order. A chunk that would run past the update slot's capacity (221,184 bytes, §12) is refused `ENOSPC`. A chunk with no session open is refused `ENOENT` and not acked.
5. `DFU_PHASE` = ERROR at any point: the failed chunk did not commit. `CMD_ERROR` holds the reason, and the session stays latched so the detail survives until a read takes it. Release with `SESSION_ABORT`. Restart with `DFU_BEGIN`.
6. Write `CMD = DFU_FINISH`. The device checks that the staged bytes are a complete MCUboot image. It checks the header magic, the TLV trailer, and the declared length within the staged bytes. Success shows in the reboot, not in the write's ACK. The device publishes `DFU_PHASE = FINISHING`, after which the reset drops the bus. A NACK on the tail of this transaction is that reset, not an error.

   A finish dropped before dispatch at a full command queue instead leaves the bus alive with `DFU_PHASE` unchanged. Resend it. `DFU_PHASE = ERROR` is a failed finish, latched without a reboot. Read `CMD_ERROR`, then release the session with `SESSION_ABORT`. `ENOENT` means no session open. `ENOEXEC` means the staged bytes are not an MCUboot image, so push `zephyr.signed.bin`.

   `ENODATA` means fewer than a full header was staged, or the image ends before the length its header declares. The flush already closed the staging session on the device, and sampling resumed. Recovery is therefore always `SESSION_ABORT` then a fresh `DFU_BEGIN`, never a resend onto the same session.
7. To abort a session, write `CMD = SESSION_ABORT` (§5). The device resumes sensor sampling and the progress cells reset to IDLE/0. An abandoned session (host crash) opens to another host after 5 s. The device drops it after 15 s.

An NXS Pod of the first interface (§2) takes the same image through its own 8-bit map, and `nxs compose` performs that push. The tool knows such an NXS Pod by the 1 it answers at `0x19` through a 1-byte pointer. It streams the image through the first interface's session.

The first interface's begin erases the same update slot, so the tool sends nothing for 4096 ms after it, as in step 2. A begin whose verdict stays pending past 8192 ms is released with the first interface's `XFER_ABORT`. After the reboot it confirms the new image through this map. `nxsd` performs the same push at the start of a camera port whose declaration names such an NXS Pod.

An NXS Pod of release 1.2 (§2) takes the image through this map's session. Release 1.2's map keeps this map's command block, command codes and chunk shape, and the push writes them at release 1.2's own cells.

### 7.4 Recovery

A device whose application firmware is damaged beyond the revert path recovers through MCUboot serial recovery (mcumgr / SMP over UART). A device in recovery **holds there** until an upload completes, so no host has to catch a boot-time window: run `mcumgr` / `smpmgr image upload`, then `smpmgr os reset`. The status LED shows two dark winks per second throughout, or one 300 ms pulse per second when no valid firmware image is present ([Device Reference §2.3](../nxs-device-reference/)).

Recovery runs the host UART at **115200 8N1**, not the 460800 the application uses (§8.1). That is the default rate of every mcumgr client, so the upload command needs no baud option. A client pinned to 460800 sees no response at all, because the bootloader is not listening at that rate.

The bootloader answers the SMP commands recovery needs: image list, image upload, console echo control, and reset. It returns `MGMT_ERR_ENOTSUP` (8) for anything else, including `os echo` and `slot info`, so check the link with `image list`. The optional `MCUMGR_PARAMETERS` query is among the unsupported commands, so a client that issues it at connect time logs one warning and proceeds. The values it would have returned are a 128-byte line length and 8 line buffers, giving a 1024-byte maximum frame. A client that defaults to fewer buffers uploads correctly but slower. Passing the buffer count explicitly (`--line-buffers 8` on `smpmgr`) restores the intended frame size.

A recovery upload writes the application slot directly and no swap follows. An image still staged in the update slot by an interrupted update takes precedence. The bootloader applies that swap at the next boot before it consults the recovery flag, so the staged image swaps over the uploaded one. It reverts again only if it fails to confirm. No UART procedure recovers from the states that need SWD. They are a corrupted bootloader region, a flash ECC double error inside a slot header or trailer, and RDP level 2.

Three entrances reach that state, covering successively worse failures.

| Entrance | Applies when |
|---|---|
| `ENTER_RECOVERY`, I²C `Cmd` 10 (§5), or the vendor ExecuteCommand `0xA008` on Cyphal | the application still answers on a host transport. `nxs <nxs-pod> run bootloader` on either transport arms the flag and cold-resets: over I²C the reset itself is the acknowledgement (§5), over Cyphal the reply precedes it. A failed flag write keeps the device in the application: the errno in `CMD_ERROR` over I²C, `STATUS_FAILURE` over Cyphal |
| Bridging mikroBUS `RST` to `CS` in place of a Click board, then resetting | the application boots but stops answering. The bridge is read once at reset. Remove it and the NXS Pod boots normally |
| Resetting an NXS Pod whose application slot holds no valid image | the image is erased, unsigned, or corrupt. No action beyond power is needed, since the NXS Pod cannot leave recovery until an image is uploaded |

The command dispatches independently of the personality runner, so it reaches a device whose personality never loaded. Recovery is a last resort, and the validated update path is §7.2/§7.3.

### 7.5 Transport arbitration (cross-transport)

The device accepts host commands on three transports, the UART host link, I²C (§3), and Cyphal/CAN-FD, and arbitrates VM-control authority. At most one transport drives control or a staged update at any instant. Egress is not arbitrated. Liveness, status, and the sample stream emit on their transport unconditionally, independent of which transport holds the control claim.

**Claim.** The arbiter is idle at boot. The first host command on an idle arbiter claims control for its transport. A command on the transport that already holds control refreshes the claim. A command on a different transport takes over control only if the current holder has no session in flight. Otherwise it is rejected.

**Reject.** A command rejected because another transport holds an in-flight session is **dropped without a reply**. On I²C the register file still tells the truth. A rejected op that had armed `CMD_ERROR` resolves to `EBUSY`, so a polling host fails immediately and by name. A rejected plain write is lost. On the reply-carrying transports the host distinguishes the drop only as a timeout and must retry.

Every reject is counted, and the `INGRESS_REJECTS` fault counter (§13) is the wire-visible evidence. I²C register reads, the `DIAG` cells included (§13.1), bypass the arbiter claim. The losing I²C host can therefore read the `DIAG` cells while still being rejected. The Cyphal copy (`aliensense.nxs.ingress_reject_count`) refreshes at the ~100 ms status cadence. Cyphal register reads do claim the arbiter, so it becomes readable there once the session ends.

**Idle release.** A held claim auto-releases after **5 s** of holder silence. Release is evaluated on the next command from another transport. A holder that keeps issuing commands (or, for a file pull, keeps receiving responses) holds control indefinitely. The cross-transport lock is therefore time-bounded: a holder that goes silent for 5 s is preempted on the next competing command, even mid-session.

**Session.** A session is the in-flight state the device must not let a competing transport interrupt:

| Transport | A session is in flight while |
|---|---|
| I²C | a DFU staging session is open (§7.3), or a file session is open (§6.14). Also while a chunked personality-image upload is in progress (§6.1), or a host-commanded calibration procedure is running (§6.9). The boot-time gyro pass is not a session: it yields to every host claim, so it never holds the transport |
| Cyphal (serial / CAN-FD) | a DFU session is active, a `uavcan.file` pull (firmware or personality) is active, or a host-commanded calibration procedure is running (§6.9) |

While any session is in flight on one transport, host commands on the other transports are rejected per *Reject* above. This is the cross-transport counterpart to the same-transport rule in §7.1. A long file pull keeps its claim alive through per-response progress, so it is not preempted mid-transfer. If the pull stalls, control is released within 5 s.

```d2 title="The transfer session, from free to released"
# The session that holds the device (Interface Description §5, §6.1, §6.9,
# §7.3): one holder at a time, from the first chunk to the release.

vars: {
  d2-config: {
    layout-engine: elk
    theme-id: 0
  }
}

direction: down

classes: {
  state: {style: {fill: "#e3ecf7"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 14; border-radius: 8}}
  live: {style: {fill: "#d9efd9"; stroke: "#2f7d3a"; stroke-width: 2; font-size: 14; border-radius: 8}}
  error: {style: {fill: "#f8d7d7"; stroke: "#a13a3a"; stroke-width: 2; font-size: 14; border-radius: 8}}
}

free: "No session\nSESSION = 0\nevery command answers" {class: state}
upload: "Upload\nSESSION = 1\nUPLOAD_SIZE announced, chunks land at\nUPLOAD_CHUNK at their cursors, in any order" {class: live}
firmware: "Firmware push\nSESSION = 2\nDFU_BEGIN erased the slot, chunks land at\nDFU_CHUNK at the cursor, DFU_PHASE and DFU_ACK\nfollow each one" {class: live}
procedure: "Procedure\nSESSION = 3\nPROC_STATE and PROC_DETAIL carry the\ngyro or mag procedure" {class: live}
held: "While a session is open\na store command reads EBUSY,\nanother transport's commands are rejected,\nthe NXS Pod door serves no sampling rows\nduring an upload" {class: state}
error: "Firmware error\nDFU_PHASE = ERROR\nthe errno in DFU_ACK" {class: error}

free -> upload: "write UPLOAD_SIZE"
free -> firmware: "CMD = DFU_BEGIN"
free -> procedure: "CMD = PROC_START"
upload -> held
firmware -> held
procedure -> held
upload -> free: "CMD = LOAD,\nCMD = SESSION_ABORT,\nor SESSION_STALE_MS without a chunk"
firmware -> free: "the reboot of DFU_FINISH,\nCMD = SESSION_ABORT,\nor SESSION_STALE_MS without a chunk"
procedure -> free: "PROC_STATE back to idle,\nor CMD = SESSION_ABORT"
firmware -> error: "a chunk or DFU_FINISH fails"
error -> free: "CMD = SESSION_ABORT"
```

## 8. UART transport

The UART carries the Cyphal/serial host link (§8.2). The electrical link is described in §8.1, the protocol framing in §8.2.

### 8.1 Link

8 data bits, no parity, 1 stop bit, no flow control. 460800 baud, with the UART hardware FIFO enabled so the link sustains a full 250 Hz sample stream without dropped frames.

### 8.2 Cyphal/serial host link

On the UART the NXS Pod is a Cyphal node, decodable by yakut / pycyphal without proprietary tooling. The electrical link is §8.1 (460800 baud, 8N1). I²C (§3) is unaffected. Firmware update and personality delivery run over this link via a standard `uavcan.file.Read` pull (§7.2). I²C update and recovery (§7.3, §7.4) remain available.

Node identity is name `com.aliensense.nxs`, node-ID `125` by default (register `uavcan.node.id`, commissioned to deconflict a CAN mesh, §8.2.7). Device behaviour (VM states, personality store, DFU model) is identical across the host transports (§1). Vendor DSDL types and registers live in the `aliensense.nxs` namespace. `axon` is the compute board's design name, fixed in the protocol for compatibility. A host that consumes only the standard `uavcan.si.sample.*` subjects never references it.

#### 8.2.1 Frame format

The host link carries one Cyphal/serial transfer per frame. A host integrator builds a frame from the constants in this section without proprietary tooling. The byte stream is identical to pycyphal's serial transport.

Single-frame transfers only. There is no segmentation, no reassembly, and no session table on the link. Every transfer fits one frame and is delivered or dropped whole.

**Frame structure.**

```
0x00 | COBS( header[24] | payload[0..512] | transfer_crc[4] ) | 0x00
```

A frame is a COBS-encoded body bracketed by `0x00` delimiters, one leading and one trailing. The body that COBS encodes is the 24-byte header, the serialized DSDL payload, and a 4-byte transfer CRC, in that order. Maximum payload is 512 bytes.

**COBS framing.** Consistent Overhead Byte Stuffing removes every `0x00` from the body so the `0x00` delimiter is unambiguous. The encoder emits the trailing delimiter, and the leading delimiter is prepended, reproducing pycyphal's `0x00 | COBS | 0x00`. The decoder skips one or more leading `0x00` bytes, since a delimiter may be shared with the prior frame in the byte stream. It then requires the body to end in the trailing `0x00`. A `0x00` inside the decoded body, a zero COBS code byte, or a run length that overruns the body fails the decode.

#### 8.2.2 Header (24 bytes)

The header is a 22-byte little-endian field block followed by a 2-byte CRC-16/CCITT-FALSE. Every multi-byte field is **little-endian except the header CRC**, which is the sole big-endian field.

| Offset | Width | Endian | Field | Value / Notes |
|---|---|---|---|---|
| 0 | 1 | — | `version` | `0x01`. A frame with any other value is dropped. |
| 1 | 1 | — | `priority` | 8-bit Cyphal priority level (0 = Exceptional … 7 = Optional). The byte is carried verbatim, and the codec does not validate or clamp it. |
| 2 | 2 | LE | `source_node_id` | Sender node-ID. `0xFFFF` = anonymous. |
| 4 | 2 | LE | `destination_node_id` | Target node-ID. `0xFFFF` = anonymous / broadcast (messages). |
| 6 | 2 | LE | `data_specifier` | Subject-ID or service-ID plus role bits, see §8.2.3. |
| 8 | 8 | LE | `transfer_id` | 64-bit transfer-ID. On receive only the low 8 bits are consumed (§8.2.6). |
| 16 | 4 | LE | `frame_index_eot` | Frame index with bit 31 = End-Of-Transfer. Single-frame: always `0x80000000`. |
| 20 | 2 | LE | `user_data` | Reserved, `0x0000`. A nonzero value is dropped. |
| 22 | 2 | **BE** | `header_crc` | CRC-16/CCITT-FALSE over bytes 0–21, appended **big-endian** (byte 22 = high, byte 23 = low). |

**Header CRC.** CRC-16/CCITT-FALSE: polynomial `0x1021`, initial value `0xFFFF`, non-reflected input and output, final XOR `0x0000`. Computed over header bytes 0–21 and appended big-endian. The receiver validates by computing the same CRC-16 over all 24 bytes (struct + appended CRC) and requiring the residue to equal `0`. A nonzero residue drops the frame.

#### 8.2.3 data\_specifier bit layout

The 16-bit `data_specifier` encodes the transfer role and the port-ID.

| Bit(s) | Mask | Meaning |
|---|---|---|
| 15 | `0x8000` | Service-not-message. Set = service transfer, clear = message transfer. |
| 14 | `0x4000` | Request-not-response. Set = request, clear = response. Defined only when bit 15 is set. |
| 14:0 | `0x7FFF` | Subject-ID, when bit 15 is clear (message). 15-bit field. |
| 13:0 | `0x3FFF` | Service-ID, when bit 15 is set (service). 14-bit field. |

Encoded role values:

| Transfer | `data_specifier` |
|---|---|
| Message | `subject_id` |
| Request | `service_id \| 0xC000` |
| Response | `service_id \| 0x8000` |

The receiver classifies on the role bits. Bit 15 set selects service (request when bit 14 set, else response) and masks the port-ID with `0x3FFF`. Bit 15 clear selects message and masks with `0x7FFF`.

#### 8.2.4 Transfer CRC

Every transfer, single-frame included, appends a 4-byte transfer CRC after the payload, inside the COBS body.

CRC-32C / Castagnoli: reflected polynomial `0x82F63B78`, initial value `0xFFFFFFFF`, reflected input and output, final XOR `0xFFFFFFFF`. Computed over the payload bytes only (not the header) and appended **little-endian**. An empty payload still carries the CRC of zero bytes. The receiver recomputes the CRC-32C over the decoded payload and drops the frame on mismatch.

#### 8.2.5 Rejection conditions

A frame failing any check below is dropped silently. There is no NAK and no error reply on the link. Failures increment internal counters (`rx_decode_errors`, `rx_overflow_errors`) that are not host-readable over this link.

| Condition | Check |
|---|---|
| COBS failure | Missing trailing delimiter, embedded `0x00`, zero code byte, or run-length overrun. |
| Undersize | Decoded body shorter than 28 bytes (24-byte header + 4-byte transfer CRC). |
| Version mismatch | Byte 0 ≠ `0x01`. |
| Bad header CRC | CRC-16/CCITT-FALSE residue over the 24-byte header ≠ `0`. |
| Multi-frame | `frame_index_eot` ≠ `0x80000000` (EOT clear or frame index nonzero). |
| Nonzero user\_data | Bytes 20–21 ≠ `0x0000`. |
| Bad transfer CRC | CRC-32C over the payload ≠ the appended little-endian value. |
| Misaddressed service | Service transfer whose `destination_node_id` is not this node's ID. |
| Out-of-range source | Non-anonymous `source_node_id` > `127` (would alias the 7-bit `CanardNodeID`). |

#### 8.2.6 Node-ID mapping

The transfer header carries 16-bit node-IDs. A transfer maps onto libcanard's 7-bit `CanardNodeID` (`CANARD_NODE_ID_MAX` = 127).

| Header `source_node_id` | Mapped `CanardNodeID` |
|---|---|
| `0xFFFF` | `CANARD_NODE_ID_UNSET` (255), anonymous. |
| `0`–`127` | The value, cast to `CanardNodeID`. |
| `128`–`0xFFFE` | Frame dropped (out-of-range source, §8.2.5). |

The `transfer_id` header field is 64-bit, but only its low 8 bits are taken into the Canard transfer on receive (`CanardTransferID` is 8-bit). A transmitter populates the full 64-bit field. The upper bytes are not consumed by the receiver.

**Served ports.**

| Port | Type | Function |
|---|---|---|
| Heartbeat | `uavcan.node.Heartbeat` (subject 7509) | 1 Hz. Health and mode track the VM error state and the DFU session |
| GetInfo | `uavcan.node.GetInfo` | device identity, with the response fields detailed under **Device identity** below |
| Registers | `uavcan.register.Access` / `.List` | read/write the registers below |
| Command | `uavcan.node.ExecuteCommand` | `COMMAND_RESTART`, 65535, reboots. `COMMAND_STORE_PERSISTENT_STATES`, 65530, validates and commits staged config (§8.2.7). `COMMAND_BEGIN_SOFTWARE_UPDATE`, 65533, and vendor `LOAD_FROM_FILE`, 0xA000, trigger a file pull (see Provisioning). Vendor `RUN` 0xA001 / `STOP` 0xA002 run / halt the personality. `SAVE` 0xA003, which ignores `parameter[0]`, `DELETE` 0xA004 and `CLEAR_STORE` 0xA005 manage the store, `DELETE` with the socket in `parameter[0]`. 0xA006 is retired and answers `STATUS_BAD_COMMAND`. `ACTIVATE` 0xA00F runs the socket in `parameter[0]` as the I²C command does (§5), an NXS Module's `SCHEDULE` socket among them. `RESET` 0xA007 unloads the personality. `ENTER_RECOVERY` 0xA008 arms MCUboot serial recovery and reboots into it, where the device holds until an upload completes (§7.4). `IDENTIFY` 0xA009 lights the status LED solid for 10 s to physically locate the NXS Pod. `CONFIRM_FW` 0xA00E confirms the running image so MCUboot keeps it across the next reset (§7.2). `CAL_GYRO` 0xA00A starts the on-device gyro still-average. `CAL_MAG_START` / `CAL_MAG_STOP` 0xA00B / 0xA00C bracket the mag collection. `CAL_ABORT` 0xA00D drops any procedure in progress without solving, and the previous calibration stays. It fails with ENOENT when nothing is running (§6.9). `CAL_RELOAD` 0xA010 applies the saved calibration record again, as the I²C `CALIB_RELOAD` does (§6.9). `LOAD_TO_SOCKET` 0xA011 pulls a file into the FILE socket in `parameter[0]`. The path follows it, then a NUL and the file's SHA-256 (§6.14). `RUN_PROGRAM` 0xA012 runs the forced program `parameter[0]` names on an NXS Module, as the I²C command does, and replies once the run ended (§6.13). A `RUN_PROGRAM` request with no `parameter[0]` answers `EINVAL` and runs nothing. A host's call waits 1 s for the reply, so a longer run ends the call in a timeout while the device runs on. Unknown commands return `STATUS_BAD_COMMAND`. A `STATUS_FAILURE` from a store, provisioning, or config-commit command leaves its reason in `aliensense.nxs.cmd_error` |
| Output descriptors | `aliensense.nxs.GetOutputInfo` (service 256) | output-field descriptors, the same data the I²C window serves (§6.6), with the `float64` scale and offset and the field byte position (`byte_off`) |
| Parameter descriptors | `aliensense.nxs.GetParamInfo` (service 257) | per-parameter descriptor: name, unit, allowed-value set, default, current value |
| Personality snapshot | `aliensense.nxs.GetDriverInfo.1.1` (service 258) | full personality snapshot the host `read_*` getters poll: name, `sample_size`, `sockets_held`, vm / runner state, error code, probe retries, … (`socket` 0xFF = the running sampling personality). With no active personality the snapshot still answers: an empty name, zero descriptors, live store and runner state. Store contents therefore stay readable on a device that has not loaded anything. A numeric socket also carries what its `STORE_DIRECTORY` entry says (§6.5). `socket_model` is the image's execution model, `socket_state` its `SocketState` and `socket_crc` the CRC-32 (IEEE) of the stored image. An empty socket and socket 0xFF read 0xFF, 0xFF and 0 there. A FILE socket answers its label as the name, its state and its CRC-32, its other fields 0. A host reads the sockets in order and stops once it has seen `sockets_held` held ones. `running_socket` reads `CLICK` while the main VM runs a stored image, 0xFF for a transient one. A host reads an NXS Pod that answers 1.0 as one that serves none of the three |
| Samples | `aliensense.nxs.RawSample.0.1` (subject 6144 default) | sample stream. Each message carries `timestamp_us`, `seq`, and ≤ 128 bytes of `data` |
| Status | `aliensense.nxs.Status.0.1` (subject 6145 default) | 1 Hz telemetry push: vm / runner state, `running_socket`, error counters, sample count, `free_sockets`, the sockets this device has that hold no image |
| Diagnostics | `uavcan.diagnostic.Record` (subject 8184, fixed) | firmware log lines at or above the severity floor (default WARNING), forwarded at Low transfer priority. Up to four records go per second, so data-plane traffic always wins arbitration. The floor is runtime-tunable via `uavcan.diagnostic.severity` |

**Type evolution.** The vendor service types and `Status` are delimited with declared extents, so a minor version bump may append fields within the extent. The extents are 48 bytes for service requests, 128 for `Status` and the `GetDriverInfo` / `GetOutputInfo` responses, 256 for the `GetParamInfo` response. An older consumer reads the prefix it knows and ignores the rest, and a newer consumer zero-fills fields an older sender does not emit. Firmware and host tooling therefore tolerate version skew in both directions across an update wave. `RawSample` is sealed: its payload is opaque bytes decoded through the `GetOutputInfo` descriptors, so sample-schema evolution happens in the descriptor, not the DSDL type.

| Register | Access | Value |
|---|---|---|
| `uavcan.node.id` | read/write, persistent | `natural16`, the node-ID, commissioned to deconflict a CAN mesh. A CAN read reports the effective ID (the compiled default `125` when uncommissioned). A serial read reports the fixed point-to-point link address `125`. Applies at the next reboot (§8.2.7) |
| `uavcan.can.bitrate` | read/write, persistent | `natural32[2]`, the CAN bit-timing profile `[arbitration, data]` in bit/s. Equal rates select Classic CAN, MTU 8 with no bit-rate switch. `data > arbitration` selects CAN FD, MTU 64. Reads the staged profile, or the compiled default `[1000000, 4000000]` when uncommissioned. A single-element write `[v]` means Classic `[v, v]`, and `[0, 0]` reverts to the compiled default. Applies at the next reboot (§8.2.7) |
| `uavcan.pub.<name>.id` | read/write, persistent | `natural16`, the subject-ID for one published topic. `<name>` ∈ {`sample`, `status`, `acceleration`, `angular_velocity`, `magnetic_field`, `temperature`, `pressure`, `gnss`, `scalar`}. Reads the effective subject-ID (the vendor-fixed default when uncommissioned). `0` disables the topic. Applies at the next reboot |
| `aliensense.nxs.decimation` | read/write, persistent | `natural16`, the device-output gate: `0` = off, `1` = every sample (default), `N` = every Nth. Live on write, committed by Save |
| `aliensense.nxs.decimation.<subject>` | read/write, persistent | `natural16`, the per-subject SI refinement on top of `decimation`. `<subject>` ∈ {`acceleration`, `angular_velocity`, `magnetic_field`, `temperature`, `pressure`, `scalar`}. `0`/`1` = every sample, `N` = every Nth. `scalar` gates the whole single-value SI block (angle, voltage, speed, …) with one factor. `temperature` defaults to 25, the rest to 1. Live on write, committed by Save |
| `aliensense.nxs.file_server_id` | read/write | `natural16`, the node-ID the personality pull (`LOAD_FROM_FILE`) fetches from. 0 (default) = the commanding node. RAM-only |
| `aliensense.nxs.sample_fifo.depth` | read/write, persistent | `natural16`, the records the I²C sample FIFO retains before it overwrites the oldest (§6.3). `0` = all the storage holds (default). Live on write, committed by Save |
| `aliensense.nxs.can_term` | read/write, persistent | `natural16`, the on-board CAN split-termination selection: `0` = off (the uncommissioned default), `1` = on, `0xFFFF` = revert to the default. Applies live (§8.2.7), and reads mirror the effective state. The Cyphal register of the device's `can_term` row (§4.5) |
| `aliensense.nxs.time_us` | read-only | `natural64`, the device µs clock at request service time, the two-way time-sync surface (§6.8) |
| `aliensense.nxs.time_sync` | read/write, volatile | `integer64`. Write `[offset µs, bound µs, rate ppb]` to discipline the synced timescale as a host source, and read `[offset, bound, rate, source]` (§6.8). Source decays to 0 when the discipline goes stale |
| `aliensense.nxs.cmd_error` | read-only | `natural16`, the result of the most recent vendor / store / provisioning ExecuteCommand: `0` = OK, otherwise the positive errno behind a `STATUS_FAILURE` reply. Examples: `EEXIST` 17 = duplicate image already stored, `ENOSPC` 28 = store full, … The Cyphal mirror of the I²C `CMD_ERROR` register (§13). The ExecuteCommand response itself carries only the stock status code. Every file pull, `BEGIN_SOFTWARE_UPDATE` and `LOAD_FROM_FILE`, marks this register `CMD_ERR_PENDING` (255) at accept and resolves it to the pull's verdict when the pull completes. The verdict is `0`, or `ENOEXEC` (8) for a file that is not an MCUboot image or a valid personality. It is `ENODATA` (61) for a truncated one, or the errno of a failed pull (§7.2). The host therefore polls this edge rather than trusting the pull's ExecuteCommand reply |
| `aliensense.nxs.io_err_count` | read-only | `natural16`, cumulative sensor-bus I/O errors since boot, including faults the device recovered and retried without sample loss. A steady rate is health telemetry worth monitoring even while the sample stream is unaffected. Saturates at 65535 |
| `aliensense.nxs.io_errno` | read-only | `natural16`, the positive errno of the latest absorbed I/O error, 0 before the first (§13.1) |
| `aliensense.nxs.probe_failed_count` | read-only | `natural16`, the entries into PROBE\_FAILED since boot, one per run whose first probe attempt failed. The attempts after it do not count. Saturates at 65535 |
| `uavcan.diagnostic.severity` | read/write | `natural16`, the capture floor for the diagnostic stream on subject 8184: `0` TRACE … `7` ALERT, default `4` (WARNING). Out-of-range writes clamp to `7`. RAM-only |
| `aliensense.nxs.param.<name>` | read/write | `natural32`, one register per loaded-personality parameter. A write sets the value, and a read returns the current. `register.List` enumerates them after the static registers. The descriptor (unit, allowed set) comes from GetParamInfo. RAM-only |
| `aliensense.nxs.calibration.acceleration` / `.angular_velocity` / `.magnetic_field` | read/write, persistent | `real32[12]`, the bucket's affine: M row-major as elements 0–8, then b as 9–11. A write stages. `calibration.commit` applies the staged record and Save persists it (§6.9) |
| `aliensense.nxs.calibration.encoder_zero` | read/write, persistent | `real32[1]`, radians added to the `angle` output, the sum wrapped into \[0, 2π) |
| `aliensense.nxs.calibration.commit` | read/write, volatile | `natural8[1]`. Writing a nonzero value validates the staged record and applies it to the running state in one step. Writing `0` discards the staged edit, and the stage re-seeds from the running record. The response carries the **result code**, not the written value. `Access` reads after the write regardless of its outcome, so a single round trip reports acceptance (`0`) or the errno. A commit refused `ECANCELED` discards the stage, and other refusals keep it |
| `aliensense.nxs.calibration.dirty` | read-only, volatile | `natural8[1]`, `1` while the staged record differs from the running one |
| `aliensense.nxs.calibration.driver_tags` | read/write, persistent | `natural32[4]`, the three bucket guards then the encoder guard, 0 = unguarded (§6.9) |
| `aliensense.nxs.calibration.progress` | read-only | `natural8[3]`, `[state, detail, result]`, the on-device procedure surface (§6.9) |
| `aliensense.nxs.calibration.epoch` | read-only | `natural16`, the record's change counter. It brackets a multi-register record read (§6.9), the same counter the I²C `CALIBRATION_EPOCH` cell serves |
| `aliensense.nxs.descriptor.epoch` | read-only, volatile | `natural16[1]`, the descriptor-set generation: 0 until the first personality load, then 1–255 wrapping past 0, bumped on every personality (re)load. The Cyphal twin of the I²C `DESCRIPTOR_EPOCH` register. A host caches descriptors (and the calibration binding it decodes with) against it and re-reads on change. The running socket cannot express a RAM-to-RAM personality swap |
| `aliensense.nxs.fw.describe` | read-only | `string`, the build identity (§6.10), the firmware's `git describe`, identical to the I²C build-info record |
| `aliensense.nxs.fw.confirmed` | read-only | `natural16`, `1` once the running image is confirmed, `0` while it runs in MCUboot's TEST state (§7.2). In that state it reverts on the next reset unless confirmed. A host reads it after an update to know the pushed image is the one running. A confirming host reads it before deciding to `CONFIRM_FW`. Treat an absent register (older firmware) as unknown, never as unconfirmed |
| `aliensense.nxs.outputs.<k>` | read-only | `natural8[256]` at most, output rows 8k to 8k + 7 of the device's description of its outputs, 32 bytes a row (§6.16). An NXS Pod serves none |
| `aliensense.nxs.generation` | read-only | `natural8[16]`, the first 16 bytes of the SHA-256 the tool computes over the generation the description belongs to (§6.16) |
| `aliensense.nxs.declaration.<k>` | read-only | `natural8[256]`, page k of the declaration the device holds, k below 256, a short page the last (§6.16) |
| `aliensense.nxs.calibration.stereo` | read-only | `natural8[256]`, the stereo calibration the device holds for its camera pair (§6.16) |

**Device identity (`GetInfo`).** The stock `uavcan.node.GetInfo` response carries the fields a host uses to identify and version-gate a node:

| Field | Type | Value |
|---|---|---|
| `name` | `string` | `com.aliensense.nxs` |
| `software_version` | `{major, minor}`, `uint8` each | the running firmware MAJOR.MINOR. The full build identity, patch level included, is the `aliensense.nxs.fw.describe` register (§6.10). Pin bookkeeping finer than the transfer proves stays with the suite tool (Integration Manual §5.4) |
| `software_vcs_revision_id` | `uint64` | firmware git commit. Two builds of one version are distinguishable, and a stock auto-updater treats an equal version with a differing revision as an update (Provisioning, above) |
| `hardware_version` | `{major, minor}`, `uint8` each | board hardware revision |
| `unique_id` | `uint8[16]` | STM32 UID96 in bytes 0–11, tail zero-padded, the board's immutable identity, used as the suite serial (Integration Manual §5.3) |

The host SDK exposes `read_fw_version()`, the build identity string (§6.10), or `"MAJOR.MINOR"` on firmware predating it. It also exposes `read_serial()`, bytes 0–11 of `unique_id`. Both are read-only and always reflect the running firmware, on every transport. Over Cyphal they use the `aliensense.nxs.fw.describe` register with `GetInfo` as the fallback. Over I²C they use the build-info transfer with the `FW_VERSION_MAJOR`/`FW_VERSION_MINOR` registers as the fallback (§3).

#### 8.2.7 Register persistence and the Save model

Config follows a running/startup model. A write takes effect in the running state and persists nothing until an explicit Save. `decimation` and its per-subject factors apply to the next sample, and a `calibration.*` write applies to the running record (§6.9). `node.id` and `pub.<name>.id` are reboot-applied, so a write stages without changing the running stream. `ExecuteCommand COMMAND_STORE_PERSISTENT_STATES` (65530) validates the staged record and commits it to NVS in one step. Out-of-range identity values are already rejected at the register write (the table below).

A Save over this transport therefore fails (`STATUS_FAILURE`, nothing written) only on the commit's own validation or a flash-write error. A shared subject-ID is legal and never rejected (§8.2.8). A device that is configured but not Saved reverts on reboot.

The persistent registers report `persistent = true`: `node.id`, `can.bitrate`, `can_term`, `sample_fifo.depth`, every `pub.<name>.id`, `decimation`, each `decimation.<subject>`, and the calibration record registers (§6.9). `file_server_id`, `uavcan.diagnostic.severity`, and `param.<name>` are RAM-only (`persistent = false`) and revert to compiled defaults on reset.

Every config register reports `mutable = true` (`calibration.progress`, a status surface, is read-only). A write is range-checked per register (`natural16`-typed, except the `natural32[2]` bit-timing pair and the `real32` calibration registers):

| Register | Write effect |
|---|---|
| `uavcan.node.id` | Staged when `0`–`125`, static, with 126/127 reserved for diagnostic and host tooling. Also staged when `255`, the anonymous sentinel: reachable over serial/I²C, the node boots silent on CAN. Also staged when `0xFFFF`, a revert to the compiled default. An out-of-range value is rejected: the response echoes the unchanged value. Applies at the next reboot |
| `uavcan.can.bitrate` | Staged when the pair is a supported profile: FD `[1M, 4M]`, `[1M, 2M]`, Classic `[1M, 1M]`, `[500k, 500k]`, `[250k, 250k]`, `[125k, 125k]`, or `[0, 0]` (revert to the compiled default). A single-element write `[v]` means Classic `[v, v]`. Anything else, including `data < arbitration`, is rejected: the response echoes the unchanged value. Applies at the next reboot |
| `uavcan.pub.<name>.id` | Staged when `0`–`8191` or `0xFFFF`, a revert to the compiled default. `0` disables the topic, and the `scalar` base is capped at `8181` so its 11-subject block stays in range. An out-of-range value is rejected: the response echoes the unchanged value. Applies at the next reboot |
| `aliensense.nxs.decimation` | Stored verbatim, applied live, no clamp |
| `aliensense.nxs.decimation.<subject>` | Stored verbatim, applied live, no clamp |
| `aliensense.nxs.sample_fifo.depth` | Staged when `0`–`255` and applied live to the queue. A larger value is rejected: the response echoes the unchanged setting |
| `aliensense.nxs.can_term` | Staged when `0`, `1`, or `0xFFFF` (revert to the default, off) and applied live to the termination pin. Anything else is rejected: the response echoes the unchanged effective state |
| `aliensense.nxs.file_server_id` | Stored when `0`–`127`. A value `> 127` is dropped |
| `aliensense.nxs.param.<name>` | Forwarded to the personality. See the acceptance note below |
| `aliensense.nxs.calibration.<name>` | Applied to the running calibration record when the value's type, element count, and contents fit the register. Otherwise ignored, and the response echoes the unchanged value, the same contract as `uavcan.node.id`. Committed by Save |

A `node.id` / `pub.<name>.id` read reports the **staged** value, the configured value or the resolved default when uncommissioned, never a bare "unconfigured" sentinel. Identity is reboot-applied. Between a write and the reboot the read echoes the staged value, while the running node keeps publishing at its boot-resolved addresses. After the reboot the two coincide. This staged echo is the write acknowledgement: a rejected write reads back unchanged.

**Node-ID is per-link.** Cyphal/serial is a point-to-point cable, with no bus and nothing to deconflict, so it is a fixed management link. Its node-ID is always the compiled default (`125`), and a `node.id` read over serial reports that link address regardless of any commissioned value. A `node.id` write (over any transport) stages the identity the **CAN** node adopts at the next reboot. A `node.id` read over CAN reports that staged/effective value.

The split is a console port, always reachable at a known address, versus a network interface at the configured, deployment-specific address. The serial link therefore stays reachable at `125` even when the CAN identity is unknown or misconfigured. Subject-IDs are not per-link, since a subject is the same on both transports.

**`can_term` drives the on-board split termination, live.** Unlike the reboot-applied identity, a termination write reaches the pin within one second, so a bench toggle needs no reboot. It persists nothing until Save, so a change that degrades the bus reverts at the next power cycle unless deliberately committed. The uncommissioned default is off. An NXS Pod joins an already-terminated bus without loading it, and only the NXS Pods at the two physical bus ends are commissioned on. Hardware of v1.0 has no termination pin, so the selection persists but drives nothing.

**`can.bitrate` selects the CAN link timing.** The pair applies to the CAN controller at boot, before the node starts. An FD profile transmits FD frames with bit-rate switch at MTU 64, and a Classic profile transmits plain data frames at MTU 8. Sample points are fixed at 0.875 for arbitration and 0.750 for data on every profile. The register is served on both Cyphal transports. The serial link, whose timing never changes, is the recovery path for a CAN link commissioned onto a profile the attached bus does not speak.

A Save on any transport commits the staged record, so a profile staged over Cyphal persists on an I²C `STORE_PERSIST` too. The host interface must drive the NXS Pod's *active* profile. A host still configured for the previous timing loses the link at the reboot that applies the new one.

**`decimation` gates the whole sample stream.** A `natural16` value `N` is stored as-is: `0` disables publication, `1` (the default) publishes every sample, `N` publishes every Nth. No clamp is applied. The gate covers both `RawSample` and every standard SI projection (the IMU `si.sample.*` and GNSS subjects fan out behind it). A freshly booted node streams at its persisted `decimation`, `1` out of the box, so no host write is needed to start the stream.

**`decimation.<subject>` refines one SI subject.** After a sample clears the device-wide gate, each SI subject is thinned again by its own factor. `0` or `1` publishes every sample that passed the gate, `N` every Nth. `temperature` ships thinned to 25 (≈ 10 Hz at a 250 Hz acquisition rate) so a slow channel does not crowd the bus. The motion subjects stream every sample. The per-subject factors do not gate `RawSample`, which always carries the full sample.

**`file_server_id` write range.** Valid values are `0`–`127` (the Cyphal node-ID range). A write with a value above `127` is discarded without effect. The Access response carries the unchanged current value, so a host detects the rejection by comparing the returned value against the value it sent.

**`param.<name>` acceptance is read-back, not response-coded.** A `natural32` value in the write request is forwarded to the personality and the validation result is discarded. The Access response is therefore identical whether the value was accepted or rejected: it always carries the parameter's live `current_value`. An out-of-set value is not signalled in the Access response on this transport. A host confirms acceptance by reading the parameter back, through a subsequent `register.Access` read or through `GetParamInfo`, whose `current_value` field reflects the applied value. On the I²C map a commit ends FAULT with `EINVAL` for a value off an enum row's list, and a range value clamps (§6.4).

#### 8.2.8 Standard SI projection

Alongside the proprietary `aliensense.nxs.RawSample.0.1` stream (subject 6144 default, §8.2), every sample is also projected onto stock `uavcan.si.sample.*` and `reg.udral` subjects. A consumer reads acceleration, angular velocity, temperature, pressure, and a geodetic point-state in physical SI units with stock Cyphal tooling. It needs no descriptor list, which the RawSample stream requires.

The firmware reads the active personality's output descriptors and decodes each numeric field to its SI physical value (`raw * effective_scale + offset`). It applies the per NXS Pod calibration (§6.9), and sends the value by semantic code (§6.6) into the matching standard subject. The *effective* scale is the descriptor's base `scale`, multiplied by the live `current_value` of a linked parameter when the field declares one (§6.6, `scale_param_index`). A runtime full-scale-range change, for example an IMU `accel_fs` write, therefore tracks on the bus with no image re-upload. The scalar and vector subjects narrow to their transfer type (`float32`), and the geodetic position is carried as `float64`.

| Source semantic(s) | Subject-ID (default) | Cyphal DSDL type | Notes |
|---|---|---|---|
| `accel_x` / `accel_y` / `accel_z` (1–3) | 6146 | `uavcan.si.sample.acceleration.Vector3.1.0` | `float32[3] meter_per_second_per_second`, with X→\[0], Y→\[1], Z→\[2] |
| `gyro_x` / `gyro_y` / `gyro_z` (4–6) | 6147 | `uavcan.si.sample.angular_velocity.Vector3.1.0` | `float32[3] radian_per_second`, with X→\[0], Y→\[1], Z→\[2] |
| `mag_x` / `mag_y` / `mag_z` (7–9) | 6151 | `uavcan.si.sample.magnetic_field_strength.Vector3.1.0` | `float32[3] tesla`, with X→\[0], Y→\[1], Z→\[2] |
| `temperature` (10) | 6148 | `uavcan.si.sample.temperature.Scalar.1.0` | `float32 kelvin`, kelvin at the source, published unchanged |
| `pressure` (11) | 6149 | `uavcan.si.sample.pressure.Scalar.1.0` | `float32 pascal` |
| scalar block `angle` (23) … `flow` (33) | `base + k`, base 6152 | `uavcan.si.sample.<quantity>.Scalar.1.0` | one `float32` per quantity. See the scalar-block rule below |
| `latitude` / `longitude` / `altitude`, codes 14–16, `vel_north` / `vel_east` / `vel_down`, codes 17–19, `pos_h_acc` / `pos_v_acc` / `vel_s_acc`, codes 20–22 | 6150 | `reg.udral.physics.kinematics.geodetic.PointStateVarTs.0.1` | Assembled from the structured-GNSS group into one position + velocity + covariance message. See the GNSS rule below |

These are the **default** subject-IDs (vendor-fixed band). Each is a `uavcan.pub.<name>.id` register a host commissions (§8.2.7). Sharing a subject-ID across nodes is legal and intended. A subscriber receives every publisher on a subject, disambiguated by source node-ID, so identical boards aggregate on the shared SI subjects with no per-board remap. Only the node-ID need be distinct.

**Scalar SI block.** The single-value SI quantities form a contiguous semantic range, `angle`, code 23, through `flow`, code 33. They are angle, voltage, electric current, length or distance, force, frequency, luminance, mass, torque, velocity or speed, and volumetric flow rate. Quantity *k*, its semantic code minus 23, publishes on `scalar_base + k`, so the block occupies `scalar_base` through `scalar_base + 10`. Every `uavcan.si.sample.<quantity>.Scalar.1.0` shares one sealed 11-byte layout, a 7-byte `SynchronizedTimestamp` then a `float32`, so a single serializer covers the whole block.

The compiled default base is 6152 (block 6152–6162). Commissioning caps the base at `8181`, keeping the whole block inside the 13-bit subject-ID space. `0` disables the block. Keep the span clear of the other subject-IDs.

**Canonical SI units.** Every field with a known SI semantic carries its semantic's canonical unit: `m/s^2`, `rad/s`, `tesla`, `kelvin`, `pascal`, and the scalar-block units. The units are declared once in the constants registry (`constants/field_semantics.yaml`) and enforced at personality compile time. A personality inherits the unit by omitting it, and declaring a conflicting unit is a compile error.

Temperature is kelvin at the source. The raw stream, the descriptor `unit` string, and the `temperature.Scalar` subject therefore carry one identical physical value in three framings. The mapper performs no NXS Pod conversion. Non-SI fields (humidity `%RH`, NMEA) declare their NXS Pod explicitly and have no standard subject.

**Geodetic (GNSS).** `PointStateVarTs` is published only when the sample carries the complete position triple: `latitude`, `longitude`, and `altitude` all present. A sample missing any of the three is suppressed entirely, rather than transmitting zeros that a consumer would read as a real position. Fix quality is not gated on-device. It rides in the covariance and in the personality's generic quality fields (fix type, satellite count). When published:

* Position latitude and longitude are radians as `float64`. Altitude is metres as `float64` (`uavcan.si.unit.length.WideScalar.1.0 meter`), referenced to **mean sea level (MSL)** per the DSDL's altitude definition. That definition reads "distance between the local mean sea level (MSL) and the focal point of the antenna". A receiver's ellipsoidal (WGS84) height is not published on this subject. Personalities expose it as the generic field `alt_ellipsoid` in the RawSample stream.
* Velocity is NED metres per second (`float32[3] meter_per_second`): `vel_north` → \[0], `vel_east` → \[1], `vel_down` → \[2]. Components default to 0 when not supplied.
* Covariance is carried on the upper-right-triangle diagonal of each 3×3 matrix (`float16[6]`, elements \[0], \[3], \[5]). Position covariance (m²) takes `pos_h_acc²` for the latitude and longitude diagonal entries and `pos_v_acc²` for the altitude entry. Velocity covariance, in (m/s)², takes `vel_s_acc²` on all three diagonal entries.
* A missing accuracy field yields the sentinel variance `1.0e6` rather than 0. So does, for velocity covariance, a fix with no velocity component supplied. A zero covariance reads as perfect certainty, and the sentinel marks the axis as effectively unknown.

**Enable / disable.** Each subject is emitted only when both a mapped field is present in the sample and its subject-ID is non-zero. An ID of `0` disables that projection. Each subject-ID is the writable, persistent `uavcan.pub.<name>.id` register (§8.2.7), host-commissionable, and `register.List` enumerates them. The defaults are the vendor-fixed band: accel 6146, gyro 6147, magnetic field 6151, temperature 6148, pressure 6149, GNSS 6150, scalar block base 6152. The compiled defaults live in the constants registry (`constants/cyphal.yaml`).

**Timestamp.** Every projected subject carries the sample's acquisition instant in its `timestamp.microsecond` field. That instant is the delivered DRDY edge (or declared frame bound) behind the sample's measure pass, or the commit instant for event-less pacing. It is never the publish moment. Where a sensor chip filters its signal, a sample's value describes a moment earlier than its stamp, and the stamp does not subtract that delay. While a pushed discipline is fresh the field carries mesh time, and otherwise the local clock in microseconds since boot (§6.8). A host translates a local stamp into its own time domain with a bounded error through the two-way sync surface (§6.8).

The scalar block, codes 23 to 33, carries the local clock always, with a discipline or without. A consumer translates its stamps before it matches them with another subject's.

**Unmapped semantics.** Humidity, code 12, and NMEA, code 13, carry descriptors (§6.6) but emit no standard subject. There is no stock humidity scalar, and NMEA is delivered only as raw bytes in the RawSample stream. The geodetic projection, subject 6150, is populated when a loaded GNSS personality emits the structured geodetic fields, codes 14–22, its binary output mode. The same personality in NMEA mode emits a single string field, leaving the subject silent.

**Provisioning.** `COMMAND_BEGIN_SOFTWARE_UPDATE`, the stock command, and vendor `LOAD_FROM_FILE`, 0xA000, each carry a file path in `parameter`. The node fetches it with `uavcan.file.Read`, offset-addressed, in 256-byte chunks, with EOF on a short read. Firmware update reads from the commanding node, the standard contract, so `yakut file-server --update-software` and Yukon (the OpenCyphal GUI) drive it unchanged. It writes to the DFU slot, then reboots into the swap.

The auto-updater gates on `GetInfo`. It pulls a package whose name matches and whose `software_version` is higher. It also pulls an equal version with a differing `software_vcs_revision_id` (the firmware git revision), and skips an exact match. `nxs <nxs-pod> run firmware` commands the pull at any version, asking first when the image is older than the one the NXS Pod runs.

The personality load reads from the `aliensense.nxs.file_server_id` register, or the commanding node when it is unset. It writes the `.nxs` image to staging, where it loads without running. The load verdict resolves in `aliensense.nxs.cmd_error`: `CMD_ERR_PENDING` until the pull completes, then `0` or the parse errno. `RUN` / `STOP` (0xA001 / 0xA002) then control the loaded personality. One pull runs at a time. A trigger arriving mid-pull is rejected with `STATUS_FAILURE`, and `aliensense.nxs.cmd_error` keeps the live pull's sentinel.

The `STATUS_SUCCESS` reply confirms the pull is armed, not that staging is prepared. The staging erase runs when the first chunk arrives. A fault after the reply, an unreachable server or a flash error, resolves the verdict in `aliensense.nxs.cmd_error`. It returns the node to `OPERATIONAL` mode without a reboot instead of failing the command.

`RawSample.data` is opaque bytes. `GetOutputInfo` supplies the per-field name, type, byte order, scale, offset, unit, and semantic needed to decode it without a personality definition on the host. The same node and services are served on Cyphal/CAN-FD when that media is built. The bring-up procedure is [`nxs-integration-manual.md`](../nxs-integration-manual/) §3 and §4: yakut configuration, register and subject access.

## 9. nxs command-line tool

Host tool for every transport, shipped on PyPI as `aliensense-nxs`. Requires Python ≥ 3.10.

```
python3 -m pip install --upgrade aliensense-nxs
nxs install personality
```

Then `nxs install <family>` names the family the host works with: `personality`, `camera` or `sensor`. It installs that family's wheel from the release with the families it builds on, one `installed <family> X.Y.Z` line each.

pip takes the platform build of the nxs wheel on a Linux host, `manylinux_2_35_aarch64` or `manylinux_2_35_x86_64`, which carries `libnxs`. `nxs install` takes the family wheels' builds for the same machine, `libnxs-pod` in the personality family's and `libnxs-camera` in the camera family's. On any other host, macOS among them, each is the pure wheel, `py3-none-any`, and carries no library. The nxs wheel carries the compiler and `nxs personality check`.

The wheel is built from the product source tree with `python3 -m build --wheel` in `sdk/`. Installing from the source tree directly (`pip install .`) requires setuptools ≥ 62 in the build environment. On hosts with older stock toolchains (Ubuntu 22.04 and derivatives) the build silently produces an empty `UNKNOWN-0.0.0` package, so use the wheel.

Global options:

* `-t {i2c,cyphal-serial,cyphal-can}`: default `$NXS_TRANSPORT`, else I²C on Linux and Cyphal/serial on macOS.
* `-b BUS`: default `$NXS_BUS`, else the one i2c NXS Pod suite.yaml declares, else the single NXS Pod answering on the platform's camera buses. Several NXS Pods refuse by name.
* `-a ADDR`: default `0x30`.
* `-p PORT`: `$NXS_PORT`, the serial device, auto-detected when omitted.
* `--baud`: default 460800.
* `--mtu {8,64}`: the Cyphal/CAN frame MTU, default `$NXS_CAN_MTU` or 64. Pass 8 on a bus running a Classic profile.
* `--remote-node-id N`: the Cyphal target node-ID, default 125, the plug-and-play factory address.
* `--version`.

The tool has six actions, `compose`, `up`, `down`, `describe`, `run` and `set`, and five commands beside them. A node of the declaration is addressed by its name, which stands before `run` and `set`: `nxs nxs-pod-cam0-a run firmware <image>`. `host` addresses the running host. A camera port's name, `cam0`, addresses its NXS Hub and its host block. `<port>/<link>`, such as `cam0/A`, addresses the camera on that link, else the NXS Pod riding it. A port and a link resolve from the declaration, else from the host's camera buses.

An inner node of a subsystem is addressed by its expanded name, `<node>-<inner>`. Every action but `describe` refuses the subsystem node's own name, in one line that names its inner nodes.

The transport flags `-t`, `-b`, `-p` and `-a` address an undeclared device: a hostless rig's NXS Module, or an NXS Pod on a bare bus. With no node named, `run` and `set` act on the NXS Pod the flags reach, the default transport included. `describe` with no target describes that NXS Pod where a transport flag is given, else the rig.

| Command | Action |
|---|---|
| `compose [-c FILE] [--dry-run [--out DIR]] [--pod NAME] [--rollback [N]] [--fdt PATH] [--yes]` | Realize `suite.yaml` as one derivation. It compiles each owned port's graph image with the host's programs inside, records the images as a generation and activates it by running the bring-up. `nxsd` runs them when it reads the declaration, else the tool does. The NXS Pods converge after the ports, each NXS Pod's store brought to the personalities the declaration names. An NXS Pod behind a port's link converges once that link is up, while the step holds the port's bus. A device that describes a port's streams is read and sent nothing, and one line says so (§6.16). The Cyphal devices follow, each by its registers, stored with `COMMAND_STORE_PERSISTENT_STATES`. A host that boots no camera bus first gets the entry that boots them, then `host: reboot needed`, exit 3, with or without a declaration. A boot table a schedule changes ends the run on one `<port>: reboot needed`, exit 3, before the port's links come up. A personality whose model the installed assets lack, or carry with other bytes, is refused before a generation is recorded. `-c` names another declaration, which the run realizes without recording a generation. `--dry-run` prints the plan and writes to no file, no device and no daemon. It reads each NXS Pod whose sockets a compose would change, and says what it would erase or replace there. The plan names the generation it would record, or the one that stands, and each port's graph image by its size and SHA-256. `--out DIR`, with `--dry-run` alone, also writes the images: `<root>.nxs` for each root, `<name>-<crc8>.nxs` for each image by its name and CRC-32, and `index.yaml`. It exits 0 where a boot table would change, and the run without `--dry-run` installs that table. `--pod NAME` converges one declared NXS Pod alone and brings no port up. One whose port's owner runs on another machine is refused, naming the port. An NXS Pod behind a link its port's record does not read up is refused, naming the link. `--rollback` activates the generation before the current one, `--rollback N` generation N, by running its schedules. It leaves `suite.yaml` as it is, and with `--dry-run` it prints that generation, its declaration's hash and each port's graph image. Before the reboot a run that ended `host: reboot needed` asks for, a rollback without `--dry-run` prints that line, exits 3 and changes nothing. Any other run of the host's own declaration before that reboot, without `--dry-run` or `--pod`, ends on that line too, exit 3. It brings no port up. `--fdt` names the base device tree the generated boot table loads, where the tool cannot pick the Jetson module's own. A path that names no file is refused with nothing written. A node the declaration names that no installed package describes is installed from the release first, on one question, `install <names> from the release? [y/N]`. `--yes` answers it, and a run with no terminal refuses with the `nxs install <names>` line. A type no node of the release offers is refused with the generation path |
| `up [<port>[/<link>]]` | Bring a port up on its graph image, or one link of it. With no target it brings up every declared port. A port whose stored graph image does not read says its line, the others come up, and the command ends 1. The port is up once two seconds of frames, counted on every camera link, arrive at its rate. A link that delivers less is refused, naming the rates delivered. The last line names the port's state and generation, `cam0: up, generation <n>` |
| `down [<port>]` | Park a port: every head in standby, the CSI output gated, and the consumers `nxsd` runs on it ended. With no target it parks every declared port. A port parks whole, so a link named is refused. A port `nxsd` is bringing up parks once that run ends |
| `describe [--json]` | The declaration against the rig, node by node. `--json` emits the `rig` document. A Cyphal device's line names each declared register it holds at another value. A subsystem node prints as `subsystem <node>: <type>`, its inner nodes under it |
| `describe <nxs-pod> [--json]` | The NXS Pod the transport flags address with no target, or one by its node's name while no `nxsd` runs. Beside `nxsd` the name prints the node's ports, pins and programs. Else it prints the device identity (`SERIAL`), VM, runner, and store status, each socket's state among them. Over I²C it adds the cam personality the NXS Pod runs, with its NXS Pod door's state and errno. The line reads `Camera:`, `no mode` before a run set one. Where none runs it names a stored one, stored and not running, by the `CAMERA` socket's `STORE_DIRECTORY` entry. It reads `(none)` for an empty socket. An NXS Pod of the first interface reads one line instead, which names `nxs compose` (§2). Then come the fault counters (§13) on transports that serve them. The `Outputs:` block follows: each output field's name, type, byte order, semantic, scale, offset, and unit (§6.6). Over I²C a held session (a calibration procedure or a firmware push) prints as `Session: held` in place of the socket details. The personality's parameters close it, each with its allowed values, current value, and default. `--json` emits the NXS Pod's `node` document: whether it answers, its serial, firmware and personality, and each parameter with its value, default, unit and values |
| `describe host [--json]` | The capture host's contract: which host, its stack and its boot entry. Each port follows with its booted lanes, its capture ids and its booted capture table |
| `describe <port> [--json]` | A camera port, `cam0`: the status of its NXS Hub and of each link, its heads and its NXS Pods. One line names each CSI output its graph image states, with its lanes and lane rate (§10.1). One line counts the values the generation settled at the port's root. `--json` emits the `root` document, whose `settled` lists each value with its `node`, `port` and `name` |
| `describe <camera> [--json]` | A camera node, or the camera `<port>/<link>` addresses: the modes and rates its laws offer on its link, and its parameters. `--json` emits the `node` document, whose report lists the camera's rows with their values in effect (§9) |
| `describe <node> [--json]` | Any other declared node: its type's parameters, each with the values its place in the declaration admits. It adds the values the declaration gives the node and the programs the node offers by hand. `--json` emits the `node` document |
| `describe <type> [--json]` | What a node of a type offers a declaration, from its description alone (§10.1). It prints the type and the product its identity names, the ports with their types and directions and the identity pins the node takes. A connector prints with its members under it. It prints each parameter with the values it admits, in the form a declaration writes. A type is a host package, an NXS Hub's deserializer compatible, `nxs-pod` or `nxs-module`, a cam personality or a click personality. It is also the name a Cyphal device's `GetInfo` serves, read from the reading `generate` kept, with its outputs and its readouts beside its parameters. An NXS Pod's ports come from its module kind, and its parameters from a live NXS Pod. The running host's ports include each SocketCAN interface it has. A type nothing installed describes is refused. A subsystem type prints its summary and its inner nodes. It prints each port it shows with its inner end, and each parameter with its inner row. `--json` emits the `type` document |
| `describe --graph [SUITE] [--images DIR]` | The file named drawn as D2: every node with its ports and parameters, every connection as an edge. A cable is one edge, labelled with each member pair it carries. A subsystem node is one container of its inner nodes. `--images` draws the connections of the graph images in `DIR` too, `<root>.nxs` for each root, as `compose --dry-run --out DIR` writes them. Without a file, the current generation, the one the last `compose` recorded, with its declaration and its images' connections. That holds also where `nxsd` runs another generation, which `nxs describe` names. Before any `compose` it draws the declaration in force |
| `describe --generations [--json]` | The generations `compose` recorded, the oldest first and the current one marked. Each line gives the number, the date, the declaration's hash, the firmware it pinned and each port's verdict at its last activation. It ends on the rows each port holds an image of beside its declared rows, `cam0 rows A <row>; B <row>; A+B <row>`. The last five are kept, and the current one is never removed. `--json` emits the `generations` document |
| `<node> run <program> [ARGS …]` | Run a program of the node's block, as `describe <node>` lists them. An NXS Pod offers the programs below. The NXS Hub, or its port by name, offers the programs its port's graph image names for it, each the schedule the image carries. `recover [A\|B]` among them runs a link's recovery (§6.15), every link it names with none given. A camera that rides an NXS Pod offers its NXS Pod's `check`. A program the node does not offer is refused, naming the ones it does. A program the image schedules, `up`, `status` or `park`, runs through `up`, `describe` and `down` |
| `host run view [<port>[/<link>] …]` | Open a window per camera link on the display, for the ports and links named, else for each port the host owns. A link named twice gets one window. Each window is a child process of `nxs`, all of them open at once, and the command ends when the last one ends (§11.4) |
| `host run install [--from PATH]` | Install the camera kernel package of the host for its OS release, on a host whose package runs an `install` program. It runs the program `install` runs, so on a Jetson it first lays the frame library of the running release. The package's file comes from the bundle directory `--from` names, else from the package's release page. Its version must be `<release>+nxsX.Y.Z`, the tool's release, with an optional Debian revision `-<n>`, and `apt-get` installs it. Over a package installed at that release, a newer build at hand installs and an older one is refused. A package installed at the same build is left as it is. One whose installed files differ from those the file at hand carries is installed again. dpkg's MD5 record judges, else the installed files themselves. A file the user cannot read decides nothing. A reboot is asked for only where a loaded module of the package differs from its installed file by build id |
| `<nxs-pod> run upload <name\|file> [--param K=V …]` | Compile a personality by name, shipped or installed, or a local `.py` given by path, and upload it. A path to a compiled `.nxs` uploads verbatim, unless it is an image the tool does not upload (§10.1). A click personality runs at once. A cam personality lands in the `CAMERA` socket and replaces the image the socket held (§6.5, §6.11). The line names the socket. An NXS Camera that answers where no NXS Pod door does refuses it before a byte, naming `run check` (§6.12) |
| `<nxs-pod> run view [--raw] [--count N] [--hz N] [--units human\|si] [--json]` | Print decoded (or raw) samples, each with its timestamp and the rate the timestamps give over the last second, from the second sample on. The closing line gives the rate over the read. `--json` is one document of fields and samples, with that rate as `rate_hz`, left out of a read of one sample |
| `<nxs-pod> run identify` | Hold the status LED lit for about 10 s to locate the NXS Pod |
| `<nxs-pod> run calibrate gyro\|mag` | Trigger the on-device solves (§6.9) with a progress readout. `mag` auto-stops at sufficient coverage. The result is applied and unsaved |
| `<nxs-pod> run calibrate accel` | Accelerometer wizard: six poses plus two check poses auto-capture on stillness. The per-axis scale and offset solve host-side and apply via the record write, unsaved (§6.9) |
| `<nxs-pod> run calibrate encoder-zero` | Declare the current angle as mechanical zero (circular mean of 50 samples), applied and unsaved |
| `<nxs-pod> run calibrate show [--full]` | The rotation the `orientation` parameter holds, per-bucket solved/identity state with the guard verdict, encoder zero. `--full` prints M and b |
| `<nxs-pod> run calibrate reset [accel\|gyro\|mag\|encoder\|all]` | Write the identity calibration, applied and unsaved |
| `<nxs-pod> run save` | Write the calibration in effect as the saved record, the one every bring-up of the NXS Pod applies (§6.9) |
| `<nxs-pod> run discard` | Restore the saved calibration record in place of an unsaved result (§6.9) |
| `<nxs-pod> run commission [--node-id N] [--subject NAME=ID …] [--can-bitrate NOM[/DATA]] [--can-term on\|off\|default] [--save] [--show]` | Commission the Cyphal node-ID / subject-IDs / CAN link (§6.7, §8.2.7). `--show` reads the current identity. `--node-id` / `--subject` / `--can-bitrate` stage and commit (reboot to apply). `--can-term` applies live and commits. `--save` alone commits staged running config, for example decimation, to NVS. Over I²C `--node-id` and `--can-bitrate` commit the device parameters, and `--subject` is refused: the subject-IDs are Cyphal registers, set over a Cyphal transport |
| `<nxs-pod> run check [--json]` | `nxs -t i2c -b <bus> -a <door> run check` proves the door at that address against the description it serves ([NXS Device Interface §13](../nxs-device-interface/)). `nxs <nxs-pod> run check` proves the NXS Pod's NXS Pod door, and with no `-a` the check takes `0x31`. It reads the header, the region table, the description through the window and the rows. It reads the power-up state, the cells it serves no value in and the read latch. Where the door serves a camera it runs the default mode first. It commits each APPLY row in range and each unsigned range but the rate past its maximum. It commits the refusals §6.4 names, the empty set, a discard, the stream gate and a RUN of the trigger row where one is served. It commits the trigger row in standby and leaves each gate as it found it. Its mode switch returns the camera to the row it ran before the check. It holds each apply to the `RUN_MS` the door painted for it. A door one address up or down with the same serial must serve the same camera rows. The power-up state holds only when the check runs first after a power cycle. It is judged at an NXS Pod's driver door while the door reads INERT. At an NXS Pod's main door it is judged at a fresh power-up, whatever the state: the counts and the `RUNS` counter at 0. Past that the check skips it, naming that reason. A map that streams, or a port nxsd holds, is refused with `nxs down <port>`. It prints a `✓` or `✗` line per check, under the word of the cells the check proves, `required`, `constant` or `absent` (§6.12). A skipped check prints a `–` line with its reason. It exits 1 when one fails. `--json` emits the `map_check` document, `door` the address checked, `doors` the doors found beside it and each check with its `word` |
| `<nxs-pod> run firmware <image> [--allow-downgrade]` | Firmware update (§7.2, §7.3). Refuses a file that is not a signed MCUboot image before touching the device. Names the running version and asks before installing an image older than it, since the bootloader has no downgrade check. `--allow-downgrade` answers for a script. It holds the bus's lock and parks the NXS Pod's streams for the push (§7.3). After the reboot it waits up to 30 s for the device and reports `✓ updated` or `✓ unchanged`. A push the NXS Pod did not take ends in `<target>: the push did not take: the NXS Pod answers <build>` and `reflash the release's bootloader and application over a debug probe` (exit 1). An image another key than the production key signed names that key, with `nxs install`. The verdict compares the build identity the device serves after the push against the one the pushed file carries. An NXS Camera that answers where no NXS Pod door does refuses it before a byte, since its bitstream updates out of band (§6.12). An NXS Module is refused in one line before a byte, since the 1.4 tool updates NXS Pods alone (§7.1) |
| `<nxs-pod> run confirm` | Confirm the running image so it survives the next reset (§7.2). Required by supervised builds, harmless on the default build |
| `<nxs-pod> run bootloader` | Enter bootloader serial recovery and hold there, on either transport |
| `<nxs-pod> run reboot` | Cold-reset the NXS Pod from the application, mid-session too: a staged update swaps in, an unconfirmed image reverts (§7.2). Either transport |
| `<node> set <key>=<value> …` | Set parameters a run takes, under the laws. The pairs apply in order, and the first that fails ends the run. A camera takes its parameters, below. The NXS Hub, or its port by name, takes the frame sync, `sync_source=fsync\|free` and `sync_fps=<fps>`. An NXS Pod takes its personality's parameters and its device's. No value reaches the declaration, and any other node refuses, naming its parameter there |
| `<nxs-pod> set <name>=<value>` | Parameter access, two families under one action: the device's parameters below and the personality's parameters (`sample_rate`, `accel_fs`, …). A device parameter's name reaches the device's parameter, whatever parameter the personality names so. A value is a number, or a name where the row's `PRESENTATION` entry names its values. A name neither family carries is refused with both lists |
| `<nxs-pod> set decimation=N` / `set decimation.<subject>=N` | Device-output decimation, the device-wide factor, or a per-subject SI factor (§8.2.8). `<subject>` is the subject's full name, such as `temperature`. Live. Persist with `run commission --save` |
| `<nxs-pod> set can-bitrate=NOMINAL[/DATA]` | CAN bit-timing profile (§8.2.7): one rate selects Classic CAN, a pair selects FD, `0` reverts to the default. Staged. Persist with `run commission --save`, and it applies at the next reboot |
| `<nxs-pod> set can-term=on\|off\|default` | On-board CAN split termination (§8.2.7). Applies live. Persist with `run commission --save` |
| `<nxs-pod> set fifo-depth=RECORDS` | Sample FIFO depth in records (§6.3), `0` = all the storage holds. Applies live. Persist with `run commission --save` |
| `<nxs-pod> set orientation=ROTATION` | The running personality's `orientation` parameter, one of the 24 rotation codes by its number or its name, `ROLL_90` (§6.9). A set applies live, and a converge sets the value the declaration states again. Where the running personality has no such parameter, the name is refused with both lists |
| `generate [<connector>] [--dry-run] [--json] [--freeze] [--draw]` | Scan the rig and write `hardware.yaml`, what answered. Seed `suite.yaml` when there is none. It sweeps every camera bus for NXS Hubs, NXS Pods and sensors. It listens on every SocketCAN interface that is up and on each serial port the declaration connects. A Cyphal device a heartbeat names is read from its registers, kept in the state store and seeded as a node of its own. Before it scans a connector, it listens on each USB serial port by its `/dev/serial/by-id/` name. It sends a port nothing until a heartbeat names a node there. It reads each NXS device there that describes its outputs and the connector they fit (§6.16), and opens no bus of that connector. A seed takes the device, and a kept declaration that lacks it names it in one line. One on a USB serial port the host package offers no port for seeds nothing, and one line names it. `<connector>` names the connector that cable reaches where the outputs fit several. `--dry-run` scans and reports and writes nothing, an NXS Pod's store included. It tries no head and names each head a run would try. `--json` prints the scan as data, the `generate` document. It names the declaration and whether the run wrote it (`rig`), the `roots` and each node with whether it was `found`. It lists the held ports under `resources`, each line of the report under `findings` and the devices under `devices`. `--freeze` writes each declared NXS Pod's live click parameters into the declaration, and the device wins. It writes no value of a camera port, no mode, no rate and no sync. With `--dry-run` it prints them and writes nothing. `--draw` draws the declaration to its topics, below, keeps a plain `suite.yaml` as it was as `suite.yaml.before-draw` and says what it did in one line. A file of the form release 1.2.0 wrote is written again from the rig, as a seed is |
| `mcp [--doc-table]` | Serve the actions to an AI agent over MCP (stdio) |
| `install [NODE\|DIRECTORY …] [--from PATH] [--yes]` | Install the release's nodes for this tool's version. With no node named it installs every node package, the NXS Pod firmware and the rig profiles, then the host's camera kernel package (`host run install`). A node named, by its name or its type, installs with the packages it requires. A host node adds its kernel package. A family, `personality`, `camera` or `sensor`, comes with the tool's wheel and prints its line after `installing <n> wheels`. A path is a personality directory, one file of a pair or a `.tar.gz`, which it checks and copies into the store. A path may also name a Click's or a camera head's `.nxs`, which lands alone in its type's directory of the store. The assets come from the release page, kept for a second run, or from the tarball or the bundle directory `--from` names. `--yes` accepts the assets' license without the prompt. A rig profile lands in `/opt/aliensense/profiles/`, its host node typed as the host it installs on |
| `personality check\|records` | A personality on the host: validate one before `install` copies it into the store, or print its trailer. `check <path> -o FILE [--param K=V …]` also compiles it to that `.nxs` image with no device, an offline producer for fleet file servers. `check` prints `ok` only for an image `run upload` admits, and refuses one past the 8192 B cap with the cap named. A compiled `.nxs` path is judged by that admission alone. `records <path> [--hex]` prints the trailer record by record (§10.1), with each record's type, length and place. The rows of `PARAMS`, `PRESENTATION`, `OUTPUTS` and `PORTS` print decoded, one row per line, and `--hex` adds each record's bytes. `records <path> --rom c` prints a personality's ROM as a C header, and `--rom hex` as a hex dump. The ROM is the cells a FIXED device serves byte for byte, its description among them. It is one personality's driver door. A personality that serves samples is refused, since its main door ends with the device's own trailer |
| `ros2 [--pod NAME] [--plan] …` | Bridge decoded samples onto ROS 2 topics, every declared NXS Pod's, or the one `--pod` names |

`run check`, `run firmware`, `run reboot` and `run bootloader` at the camera door of a release 1.2 NXS Pod (§2) refuse before a write, in one line.

The declaration names the door the NXS Pod straps, its `address` row. On a bus no camera connector rides it is the address typed. The line is then `the camera door @<door> is a release 1.2 NXS Pod's, whose NXS Pod door is <door - 1>`. The line under it is the command typed with its address moved to the NXS Pod door. A command that spells no address gets the row `nodes.<nxs-pod>.parameters.address: <door - 1>` instead.

Behind an NXS Hub no declaration names, the address typed is an alias, so the line names it alone: `the camera door @<address> is a release 1.2 NXS Pod's`. Its next line is the row `nodes.<nxs-pod>.parameters.address` with no value. `run check` asks for the strap at such a door alone.

Where a declaration names the NXS Pod at that door, `run firmware`, `run reboot` and `run bootloader` print `declared at the camera door of a release 1.2 NXS Pod, not at its NXS Pod door`. The line under it is that NXS Pod's row with its NXS Pod door, such as `nodes.u1.parameters.address: 0x30`. `run check` reads no declared NXS Pod, and its row names `<nxs-pod>`. Exit status 1.

A declaration states its release as its first key, `nxs: "1.4"`. A tool reads a file of its own major release, a later minor among them, and refuses a file of another major, naming both releases. A file with no `nxs` key, or of a release before 1.3, is refused in one line, `suite.yaml: this declaration is from before NXS 1.3.0: nxs generate --draw draws it`.

A declaration draws its topics. The host offers each camera link's frames as the output `<port>.frames.<link>`, and `<port>.frames` for a camera on the connector itself. An NXS Pod offers its Click's samples as `samples`. Each stream connection into the `ros2` node runs one process with its topics. A link's frames give its camera node, an `encoder` node's `encoded` output gives an encoded node, and an NXS Pod's `samples` give its sample bridge. A connection that is not drawn runs no process and gives no topic.

`nxs generate --draw` draws a file of this form. It writes the key and adds the `ros2` node. It feeds each camera link's frames into `ros2.frames` beside a JPEG encoder whose output joins it, and each Click's samples into `ros2.records`. It draws only an output with nothing drawn from it, so a second run prints `<path>: nothing to draw`. A seed `generate` writes is drawn the same way.

A subsystem is a node type whose node package holds its drawing, a body of inner nodes and connections, in place of a block. A wheel-built node package holds the drawing as `<type>.nxs`, which the build makes from the author's `subsystem.yaml` (§10.1), and a source checkout holds the `subsystem.yaml`. The body maps each port it shows to one inner end and each parameter it shows to one inner row. The loader replaces each subsystem node with its body before anything reads the graph, each inner node named `<node>-<inner>`. A connection names a port the subsystem shows, `<node>.<port>`. An end that names any other port of it is refused, naming the ports it shows ([Integration & Operation Manual §5.1](../nxs-integration-manual/)).

A declaration with no host node, where an NXS Module's `mezz` connector joins an NXS Hub's `mezz` connector, describes a rig that NXS Module owns. `compose` then runs on any machine that reaches it, by the transport its command line names. That is `nxs -t cyphal-serial -p <port> compose`, or `-t i2c -b <bus> -a <address>`, and the file declares no such machine. It compiles each port's graph image with no step of the owner. It judges each camera link's mode by the NXS Module's capture rows, as on a host. They take RAW10 alone, one format for both links, and a frame from 96x32 to 2688x4094.

It records the generation in that machine's store as on a host, and a file `-c` names records none. It writes no personality, parameter or model to the NXS Module, and leaves its firmware as it is (§7.1). It saves the images the graph names first, in the order of their names, each into the IMAGE socket the NXS Module picks for it. Then it saves the graph image, which takes the `SCHEDULE` socket, and runs that socket with `ACTIVATE` (§6.13). It finds each socket by the image's CRC-32 and sends no image a socket holds already. Each image sent prints `<port>: <name> uploaded to <module>'s <socket> socket`, the graph image's as `graph image <n> B`.

It reads `VM_STATE` every 0.5 s until it leaves `RUNNING`, for 120 s at most, and prints the lines the device log carried, indented. It then reads `VM_ERROR` as the verdict. A verdict of 0 prints `<port>: up on <module>`, exit 0. Any other prints `<port>: the schedule on <module> refused: <errno name> (<code>)` and the transport's `describe` command under it, exit 1. A graph image the store holds whose last run ended 0 is left as it runs, `<port>: <module> runs this graph image, left as it runs`, exit 0. The NXS Module keeps the images its store holds.

A transport nothing answers on prints `<module>: no answer on <link>`, exit 1. Over I²C a device that answers as an NXS Pod takes no image, exit 1. A `compose` with no `-p` on a Cyphal transport, or no `-b` on I²C, refuses each port, `<port>: its owner <module> runs on another machine`, exit 2. A rig two NXS Modules own refuses each port the same way, since one transport reaches one NXS Module.

`--dry-run` reads no device and prints the generation it would record and each port's graph image with its size and SHA-256. With `--out DIR` it also writes the images a firmware build reads, as on a host, and ends 0 with no transport named. `--rollback [N]` activates the earlier generation of that machine's store and puts its images into the NXS Module the same way.

`nxs describe <module>`, or a `describe` the transport flags address, adds a `Schedule:` line with the port and how the last run ended.

A camera port runs under the actions: `nxs up cam0`, `nxs down cam0`, `nxs describe cam0`, `nxs describe cam0/A`, `nxs cam0/A set fps=30` and `nxs host run view cam0/A`. The [Integration & Operation Manual §5](../nxs-integration-manual/) and the [Cam Personality Reference](../nxs-cam-personalities/) specify them.

The camera family's wheel, `aliensense-nxs-camera`, installs a second command, `nxs-camera <port> [<link>]`. It runs a port's camera nodes, the owners of its links' frames, on a host where `nxsd` does not run ([Integration & Operation Manual §4.11](../nxs-integration-manual/)). It serves each link of the port whose owner the declaration draws, or the one link named, until SIGINT or SIGTERM. It exits 0 then, 1 on a refusal or once every owner ended by itself, and 2 for a command line it does not read. A link the declaration draws into no `ros2` node has no owner, so one program reads it. A pipeline that needs the picture twice uses GStreamer's `tee`.

On an NXS Pod's link and on an NXS Camera, `describe` and `set` take the map's rows by name (§4.5). `describe <camera>` lists the APPLY rows that are not read-only as parameters, and `fps`, `gain_db` and `mode` for the rate, gain and mode rows. `set <parameter>=<value>` commits the parameter's row in the row's unit (§6.4). `exposure` also takes a time, `4ms` or `4000us`, `gain_db` takes decibels, and `fps` takes a rate the laws judge, committed in milli-frames per second. Any other parameter takes a whole number in its row's unit. A parameter the camera does not have goes to the NXS Pod it rides, as that NXS Pod's parameter.

A stream, trigger or read-only row takes no `set`. `set mode=<row>` runs the link's bring-up at that row, and on an NXS Hub `set sync_source=fsync` converts the trigger. Under frame sync an NXS Pod's head converts by a commit of its trigger row between a GATE 0 and GATE 1 of its stream. `nxsd` copies an NXS Pod pair's gain by commits of the gain row, in millidecibels. A head with no NXS Pod that is not an NXS Camera keeps the host's register path.

A set of `exposure`, `gain` or `gain_db` is refused, exit 2, on a link whose image processor runs auto exposure. Its line names the process the loop runs in, `cam0/A: the image processor's auto exposure sets exposure on this link, in the capture session of nxsd's camera node (pid 2210)`. The next line names the command that takes the loop off the link, `  - nxs <camera> set auto_exposure=off`. A node `nxs-camera` started reads `nxs-camera's camera node`, and a pipeline that opens the link itself reads `in nxssrc (pid 4411)`.

A way out stands under a refusal only where it composes on the host's rows. Under a refused set a declared way stands only where the set then runs, or where it declares the row owning what the set asks. A set way is a next step, and the same set may be refused after it with a next step of its own.

`set orientation=<rotation>` applies live. The `calibrate` program leaves its result applied and unsaved, and a power-cycle reverts it (§8.2.7). `run save` keeps it, and `run discard` restores the saved record.

The lines below address the one NXS Pod the default transport reaches. `describe` takes the bus, since with no target and no transport flag it describes the rig.

```
nxs describe
nxs run upload iam20680 --param sample_rate=250
nxs personality check ./my_sensor.py -o my_sensor.nxs
nxs -b /dev/i2c-2 describe
nxs run view
nxs set decimation=2
nxs run commission --show
nxs run commission --node-id 10
nxs run firmware zephyr.signed.bin
```

Every command ends with one of the exit statuses below. A caller treats every other non-zero status as a failure.

| Status | Meaning |
|---|---|
| `0` | Done |
| `1` | A failure, a finding, or a refusal the row below does not name. A declaration the loader refuses at `compose` or `describe` ends 1, and so does a node type the install offer refuses |
| `2` | A refused command line: an argument the parser refuses, a node nothing names, or a link the program does not run on. A camera port's action this host refuses ends 2 too. Its line names a device this user may not open, a camera or NXS Hub nothing installed here serves, or a value the laws refuse |
| `3` | The change needs a reboot to take effect |
| `130` | Ctrl-C ended the command, with the status a shell reads for a process that SIGINT ended. A read of a device in flight ends first. `nxs host run view` and `nxs <nxs-pod> run view` run until Ctrl-C, so it ends them in `0` |
| `141` | The reader of the command's output closed it early, as `nxs describe \| head -5` and `nxs compose 2>&1 \| head -1` do. The command prints nothing about it and ends with the status a shell reads for a process that SIGPIPE ended |

### 9.1 Programmatic surface (NxsClient)

The same operations are available as a transport-independent Python SDK, `nxs.personality.client.NxsClient`, which the CLI and the suite tooling are themselves built on. Code written against it runs unchanged across transports, since the transport is a constructor argument:

```python
from nxs.personality.transports import open_client
c = open_client("i2c", bus="/dev/i2c-2", address=0x30)   # or "cyphal-serial", "cyphal-can"
c.upload_image(image); c.vm_run(); c.set_param("sample_rate", 250)
for sample in c.iter_samples():       # decoded from device descriptors
    handle(sample.values)
```

`NxsClient` is a synchronous contract (`abc.ABC`). Transport-specific operations (bootloader recovery, stored-image peek, commissioning, CAN bit timing, CAN termination) are typed capability interfaces queried with `isinstance`. The interfaces are `SupportsRecovery`, `SupportsSocketPeek`, `SupportsCommissioning`, `SupportsBitTiming`, `SupportsCanTermination`. Streaming yields decoded `Sample`s and re-syncs decoding to `DESCRIPTOR_EPOCH` (§6.6). The commands that drive it are §9, and the workflows [`nxs-integration-manual.md`](../nxs-integration-manual/) §4.

Release 1.2.0's `nxs.client` is `nxs.personality.client`, and its `nxs.transports` is `nxs.personality.transports`. `import nxs.client` and `import nxs.transports` raise `ImportError`, whose line names the package of both, `nxs.personality`.

Each name the old `nxs.client` exported answers in `nxs.personality.client`. `ACTIVE_SLOT` reads as `RUNNING_SOCKET`. Reading `peek_slot`, `SupportsSlotPeek` or `SUPPORTED_PROTO_VERSION` as an attribute raises `AttributeError`, whose text names what to read instead. `from nxs.personality.client import` of one of them fails as for any missing name.

Release 1.2.0's `nxs.open_client` and its `nxs.cam` package left the top level. Reading `nxs.open_client` raises `AttributeError` that names `nxs.personality.transports.open_client`, and reading `nxs.cam` or a name under it names `nxs.camera`. `from nxs import open_client` fails with Python's `cannot import name`. `import nxs.cam.laws` raises `ImportError` with the line `nxs.cam: a package of release 1.2.0; next: nxs.camera`.

`NxsClient` offers none of release 1.2.0's `save_slot`, `delete_slot`, `read_active_slot`, `read_store_count`, `cycle` and `interface_version`. Calling one on a client raises `AttributeError`, whose text names the call that replaces it. A store socket holds one image, so nothing advances. `cycle` names `activate(socket)` of the client `open_client` returns.

`SupportsCameraRun.read_personality_info` names its parameter `socket`. `SupportsCalibration` requires `discard_calibration`, and `NxsClient` requires `save` and `delete`. A class written against the 1.2.0 interfaces adds them.

### 9.2 Stability of the host library and the JSON documents

The C headers and the documents the commands print under `--json` keep their shape from 1.3.0 on. The headers are `nxs.h` and `nxs_root.h` of `libnxs`, `nxs_device.h` and `nxs_pod.h` of `libnxs-pod`, `nxs_camera.h` of `libnxs-camera`, and `Frames.h`. A wheel installs them under `nxs/_lib/include/redbrain/nxs/`. The library's other headers are private, `nxs_look.h` among them, and these rules do not cover them. 1.1.0 and 1.2.0 previewed the public ones, so a program built against their headers rebuilds against 1.3.0. The rules:

* A struct in any of these headers keeps its size, its layout and the meaning of each field in every later release. A program built against an earlier header therefore keeps working against a later library. A new field arrives as a new struct with its own function beside the released one. `nxs_capture_timing_of` reads a triggered link's frame timing beside `nxs_capture_of`, and `nxs_device_read_cam_runs` reads the camera-run counter beside `nxs_device_read_diag`. The model update arrives the same way, at the header's end: `nxs_device_read_model`, `nxs_device_push_model` and their struct. A function keeps its signature and the meaning of its return values, and an enum keeps every value it has.
* Two exceptions hold to that rule. Release 1.3.0 makes `nxs_capture` a link's capture record and grows `nxs_frame`, `nxs_report` and `nxs_graph_report` in place, as the rules below state. It also renames the device client and gives the store's calls by socket, below.
* Release 1.3.0 splits the library in three. `libnxs` holds the executor: the bus, the VM, the graph, the port Context, the frames and the runner table, which `nxs.h` declares. `libnxs-pod` holds the client of the NXS Device Interface, which `nxs_device.h` declares: `nxs_device_*`, `nxs_door_*`, `nxs_stream_*` and `nxs_cyphal_*`. `nxs_pod.h` stays the header of the NXS Pod's host library. `nxs_device.h` includes `nxs.h`, and a program that reaches a device, a door or a Cyphal link links both libraries. `libnxs` exports no device, door or Cyphal name.
* Release 1.3.0 renames the device client, since it serves every device of the interface. 1.2.0's `nxs_pod_*` calls are `nxs_device_*`, each with its signature, and `nxs_device.h` declares them. `nxs_device_time_sync` is 1.2.0's `nxs_pod_time_sync`. A program built against 1.2.0's header takes the new names.
* `libnxs-camera` runs a port's camera blocks, the runners `door` and `camera`, which `nxs_camera.h` declares: `nxs_camera_*`. `nxs_camera.h` includes `nxs.h`, and a program that opens a camera block links `libnxs` and `libnxs-camera`.
* `libnxs-pod` serves every device that speaks the interface, an NXS Pod and an NXS Camera alike. It reaches a bus through the handle `nxs_bus_open` returns, and release 1.3.0 adds the bus calls it rides. `nxs_bus_transfer(bus, msgs, n)` runs up to `NXS_BUS_MSGS`, 4, messages of `nxs_bus_msg` as one transaction. `nxs_bus_hold` holds the bus's lock across a commit's window until `nxs_bus_release`. It returns 1 when it took the lock, and 0 when the caller's thread holds the bus already.
* Release 1.3.0 adds `nxs_bus_commit(bus, window, rows, n)`, which asks the bus's committer for one commit at a door (§6.4). The caller holds the bus and passes the rows in index order, each once. `nxs_bus_window`, 16 bytes, names the door: `staged`, `addr`, `epoch` and `floor_ms` in, then `state`, `error`, `run_ms` and `held_ms` out. `nxs_door_commit`, `nxs_camera_commit`, a graph's set and the tick's copy all commit through it.
* `nxs_bus_commit` returns 0 once the commit ended READY or FAULT, and `window->state` says which. A bus with no committer for the door answers `-ENOTSUP` and writes nothing, and the caller runs the window itself. On a Linux host whose door driver is loaded with no `/dev/nxs-door`, it answers `-ENOPKG`. A node that refuses the open answers `-EACCES` or `-EPERM`, with no transfer.
* A door the driver is bound at and does not serve answers `-EPROTONOSUPPORT`. `-EBUSY` with `state` 0 is a door that read BUSY at its first read, with nothing written. `-EBUSY` with `state` BUSY is a run past its painted bound. A transfer the adapter failed inside the window answers its errno, and the driver discarded a marked set. `-ENODATA`, `-ESTALE`, `-EPROTO`, `-EBADMSG` and `-EINVAL` answer as `nxs_door_commit`'s do.
* After `nxs install` the node is the operator's, the user who ran the install, mode 0600. `nxs_door_commit` and the tool name each refusal with its step. A user the node refuses reads `commits through its kernel driver, and /dev/nxs-door refuses this user` and `sudo usermod -aG i2c "$USER", then log in again`. A driver with no node reads `the kernel door driver on this host offers no /dev/nxs-door` and `nxs install`.
* Release 1.3.0 adds `nxs_run_span(bus, primary_addr, image, image_len, params, num_params, span, bound_ms, abort, report)`. It runs one `nxs_span` of a personality image inside a bound and until an abort. `NXS_SPAN_WHOLE`, 0, runs the program from its top, its probe judged on the way. `NXS_SPAN_PROBE`, 1, runs the probe alone and ends 0 at the probe's end with its verdict. `NXS_SPAN_BODY`, 2, starts at the probe's length and judges no probe. The probe of an image without one and the body of an image that is all probe end 0 at once.
* `bound_ms` ends the run with `-ETIME` once it passes, and 0 sets no bound. A nonzero `*abort` ends the run with `-ECANCELED` before its next step, and NULL sets none. With either one the program's waits yield every 10 ms, so the abort lands within one step. A span past `NXS_SPAN_BODY` returns `-EINVAL`. A later run of the image the handle's VM holds starts that program over, unsealed once. `nxs_run` keeps its signature and runs `NXS_SPAN_WHOLE` with no bound and no abort.
* With a bound, `nxs_run_span` repeats a failed transfer of a camera personality's apply twice, 1 ms apart. An apply changes the exposure, the gain, the frame rate or an image row of a running sensor. Every other transfer it repeats eight times, 150 ms apart, with a bound and with none.
* Release 1.3.0 grows `nxs_report` to 128 bytes. `probed` reads 1 where the run ended the image's probe, and `probe` then holds the probe's `ProbeVerdict` code. `elapsed_ms` is the time the run took, its load included.
* Release 1.3.0 adds `nxs_runners_load(library)`, which loads a runner library into `libnxs`. A block's row names its runner: `vm` and `owner` are the executor's own, and any other name is a kind a loaded library serves. `libnxs-pod` serves `pod`, an NXS Pod door's programs. `libnxs-camera` serves `door` and `camera`, a camera door over the NXS Device Interface and a head with no NXS Pod. A program calls `nxs_runners_load` with each path before its first graph call on an image with such a block.
* The tool loads `libnxs-pod` at the path its NXS Pod block's description names and `libnxs-camera` beside it. `nxs describe host` prints the libraries' paths.
* `nxs_runners_load` returns 0, also for a library already loaded. It returns `-ENOENT` where no file is at the path, and for a bare name the linker does not find or cannot load. It returns `-ENOEXEC` for a file that does not load, exports no table or states a size short of the table. It returns the same for a table that leaves a function but `cells` NULL or comes from another `MAJOR.MINOR`. It returns `-EEXIST` for a kind a loaded library serves, `-ENOSPC` past four tables, and `-EINVAL` for a NULL or over-long name.
* A graph call on an image whose block names a kind no loaded library serves returns `-ENOTSUP`. Its report's refusal names the block and the kind, `nxs-pod-cam0-a: no loaded runner library serves pod`.
* A runner library exports `NXS_RUNNER_ENTRY`, the function `nxs_runner_entry`, which answers a pointer to the table `nxs_runner`. The table holds `major` and `minor`, the NXS release that built the library, then `kinds`, the runner names it serves, NULL after the last. Its functions follow: `open`, `run`, `set`, `read`, `status`, `values`, `input`, `abort`, `close` and `cells`. NULL pointers then take the table to 128 bytes at any pointer width.
* `open(bus, image, image_len, session)` starts a session on the owner's bus for a graph image that names one of the library's kinds, and for no other. The others take the session and the index of the kind, and answer as the executor's own runs do. Their structs are `nxs_runner_step`, `nxs_runner_value` and `nxs_runner_owner`, the owner's store, its log and each block's record.
* `cells(session, kind, block, array, first, out, n, owner, why)` reads `n` cells of one cell array of a block, rows `first` on. `array` is 0 `LIVE`, 1 `MIN`, 2 `MAX` or 3 `STEP`, as `nxs_camera_cells` reads them. A table may leave `cells` NULL, and a cells read of its blocks then answers `-ENOTSUP`. `libnxs-pod` serves none.
* A runner library exports `NXS_RUNNER_SIZE`, the constant `nxs_runner_size`, which states the size of its table. `nxs_runners_load` reads the table by it. A library that states no size exports the table up to `close`, and its blocks offer no cells.
* `nxs_runner_owner`, 48 bytes, carries `read_record` and `keep_record` before `ctx`. A runner keeps up to `NXS_RECORD_LEN`, 128, bytes per block between calls, and `libnxs` never reads them. A call with no environment reads the same record. A record of another boot, or kept for another image of the block's, reads empty, and a resource taken down clears its blocks' records. Each runner call that takes the owner runs under the bus's lock, and a record call off it answers `-ENOLCK`. A record call answers `-EINVAL` for a block past the image's rows or more than 128 bytes, and §6.15 states where the records live.
* A camera block's step entry below 16 is a camera action, `CamAction`, and 16 plus a row commits that row at the step's value. Both kinds answer alike. A `camera` block's commit runs on the caller's thread, on the handle's VM, and takes no lock. It ends inside its kind's bound or inside 10 s, whichever is longer. Its state between two calls is the block's record.
* A `door` block's every call that reaches its rows checks that the camera door serves the description of the block's image. It compares the CRC-32 of the door's description with that of the image's trailer. The owner's store answers the image the block's row names. Another description is refused `-ESTALE`, naming the door and the block's image. The block's record keeps a passed check for the door's `DESCRIPTOR_EPOCH`, and the errno of the last commit that ended FAULT until one ends READY. A load or a clear of the cam personality moves the epoch, and the door's description is read again.
* A status pass whose owner holds no image of a `door` block reads the door's `state` and `probe` alone, with no check. A call with no store passes the check only where the block's record keeps it. It is refused `-ENOENT` otherwise.
* While a door is INERT it refuses a commit `-ENODATA`. A `camera` block takes a commit of RUN rows then, which configures its head. It also takes its stream row alone at 0, which parks a head the empty record says nothing of, and stays INERT.
* A value input commits its row on a `door` block. A `camera` block commits none and answers 0, so the executor's tick takes nothing into a head with no NXS Pod.
* Release 1.3.0 adds the camera ABI, `nxs_camera.h` of `libnxs-camera`. `nxs_camera_open(bus, graph, graph_len, env, block, err)` opens block `block` of a graph image as the camera its runner names. `env->find_image` answers a `camera` block's image, of which the handle keeps a copy. It answers a `door` block's image too, whose description the handle holds the door to. `nxs_camera_status` reads `nxs_camera_door`, the door's `state`, `error` and `probe`. `nxs_camera_cells(camera, array, first, out, n)` reads `n` cells of `LIVE`, `MIN`, `MAX` or `STEP`, 0 to 3.
* `nxs_camera_open` holds either block's image to the name and the bytes' CRC-32 the block's row names, and answers `EBADMSG` for another.
* `nxs_camera_commit(camera, rows, n, end)` commits rows of one kind as one commit, so a frame library commits an exposure and a gain in one call. `nxs_camera_close` frees the handle.
* Each camera call holds the bus's lock for its span, as `nxs_bus_hold` does. It passes through a lock the caller's thread holds and waits out another program's, `-EBUSY` past the wait. A `camera` block's call reads the block's record first, and its commit keeps it inside the hold. `nxs_camera_commit` returns 0 once the commit ends READY or FAULT, and `end` says which. It returns `-ENODATA` while the door is INERT, and `-EINVAL` for a row past `ROW_CAPACITY` or a row named twice. A row the door holds no cell for ends the commit FAULT with `EINVAL`.
* `nxs_camera_open` returns NULL with `*err` `ENOTSUP` for a block of another runner. `nxs_camera_runner` answers the library's runner table for a program that links the library.
* Release 1.3.0 adds the taker of a passive node's control events to the camera ABI, Linux's alone. `nxs_camera_events_open(record, why)` starts it on a link's capture record, on a thread of its own. It answers NULL with `why->state` 0 for a block a door runs, which follows its own controls. It answers the same for a record that names no image, whatever other key it lacks. `nxs_camera_events_close` ends it after the commit in flight, which the block's record keeps.
* A pass runs at the open and at each control event of the node. It commits the exposure and the gain the node holds where they moved since the last pass, in one commit. It paints the node's line and the exposure's bounds on the node's owner controls where they moved. It then writes back each control whose value is not the head's. After every pass the node's exposure and gain read what the head runs, to within one line.
* `nxs_camera_events_status` fills `nxs_camera_events_report`, 16 bytes: `state`, three reserved bytes, `error`, `commits` and `faults`. `error` is the host's errno behind the state. `state` 0, `NXS_EVENTS_NONE`, says nothing: no pass has ended yet. A pass reads `NXS_EVENTS_FOLLOWED` 1, `NXS_EVENTS_INERT` 2, `NXS_EVENTS_BUS_HELD` 3, `NXS_EVENTS_FAULT` 4 or `NXS_EVENTS_NODE` 5, a node call that failed while the thread runs on. `NXS_EVENTS_ENDED` 11 is a thread that has ended, and no pass runs again. A node that went away ends it with `ENODEV`.
* An open that fails fills `why` with the stage it failed at and its errno. `NXS_EVENTS_RECORD` 6 is a key or a file the record names that is missing, `ENOENT`, or an image path past its buffer, `EINVAL`. An image whose bytes are not the ones the block names is `ESTALE`, and a file past 8 KiB `EFBIG`. Then come `NXS_EVENTS_BUS` 7, `NXS_EVENTS_CAMERA` 8 and `NXS_EVENTS_NODE` 5, the node's own.
* `NXS_EVENTS_NO_PAINT` 9 is a node that takes no owner's paint, an older kernel package, and `NXS_EVENTS_NO_LINE` 10 a head whose personality serves no line row. Both are `ENOTSUP`.
* Release 1.3.0 adds `nxs_runners_add(table)`, which adds a runner table the program links into itself. An NXS Module's firmware adds each linked library's table before its first graph call. It adds the NXS Pod client's `nxs_runner_entry` and the camera library's `nxs_camera_runner`. Its build carries no `nxs_runners_load`. The added and the loaded tables share four places, and `nxs_runners_add` returns as `nxs_runners_load` does for a table, `-EINVAL` for a NULL one.
* Release 1.3.0 removes `nxs_door_naks`: a NAK is a fault, never a repeat, so no count exists. `nxs_door_read` and `nxs_door_write` return the bus's errno for one, where 1.2.0 returned `-EBUSY` past its repeats. A program that called the count rebuilds without it.
* Release 1.3.0 gives the store's calls by socket (§6.5), a `StoreSocket` each. `nxs_device_socket_info(dev, socket, out)` fills `nxs_socket_info` with what the socket's directory entry and `STORE_CRC` say. A FILE socket reads its label, its state and its CRC-32, and `model` reads 0xFF. `nxs_device_personality_info(dev, socket, out)` reads the personality the socket holds. `nxs_device_save(dev)` keeps the running image in its socket, and `nxs_device_delete(dev, socket)` empties a socket. `nxs_device_clear_store(dev)` empties every socket, and `nxs_device_activate(dev, socket)` runs a socket's image, an NXS Module's schedule among them (§6.13).
* `nxs_socket_info.held` is the count of held sockets the transport serves with the answer, 0xFF over I²C.
* `nxs_socket_info.error_code` is the device's error code with the answer, `GetDriverInfo`'s `error_code` over Cyphal. The register map serves none, and it reads 0 over I²C.
* Release 1.3.0 adds `nxs_device_upload_to_socket(dev, socket, file, data, len)`, which runs either load of a file into a FILE socket and returns at its verdict (§6.14). `file` is an `nxs_model`, the file's name and the SHA-256 the I²C finish checks.
* They replace 1.2.0's slot calls and their structs, `cycle` among them. A program that called them takes the socket calls. `nxs_device_read_log` reads an NXS Module's log (§6.13).
* Release 1.3.0 adds `nxs_param_kind`, the kinds a row's `KIND` byte names: `NXS_PARAM_KIND_APPLY` 0, `NXS_PARAM_KIND_RUN` 1 and `NXS_PARAM_KIND_GATE` 2. `nxs_param_info.kind` holds one, or 0xFF where the transport serves none.
* Release 1.3.0 adds the Cyphal link that reaches any node, at the header's end. Its functions are `nxs_cyphal_open_can`, `nxs_cyphal_open_serial`, `nxs_cyphal_open_scripted`, `nxs_cyphal_listen`, `nxs_cyphal_get_info`, `nxs_cyphal_register_name`, `nxs_cyphal_register_access`, `nxs_cyphal_execute` and `nxs_cyphal_close`. Its structs are `nxs_register_value`, `nxs_register`, `nxs_cyphal_info` and `nxs_cyphal_node`.
* Release 1.3.0 adds `nxs_frames_load(library, data_dir)`, which loads a host's frame library. Every later `nxs_frames_open` opens its session through that library. A program calls it once, before its first `nxs_frames_open`. `library` is the shared object's path or a name the linker resolves, and `data_dir` the host package's data directory, NULL where the library reads none. On a Jetson the library is `libnxs-argus.so`, the Argus session, which the Jetson host package's wheel carries and whose path the host package hands over. It hands the format `nxs_frames_open` asks for: RGB8 and NV12 through the video image compositor, MONO8 as the luma plane.
* `nxs_frames_load` returns 0, also for a library already loaded. It returns `-ENOENT` where no file is at the path, and for a bare name the linker does not find or cannot load. It returns `-ENOEXEC` for a file that does not load, exports no table or comes from another `MAJOR.MINOR`. It returns the same for a table that leaves an entry other than `load`, `planes`, `share`, `adopt` and `drop` NULL.
* `nxs_frames_load` returns `-ENOTSUP` for a `data_dir` handed to a library without `load`, and the negative errno the library's `load` refuses with. It returns `-EBUSY` while another library is loaded, and `-EINVAL` for a NULL or over-long name. `nxs_frames_open` answers `ENOTSUP` until a library is loaded, and `nxs_frames_supported` reads 1 once one is.
* A frame library exports `NXS_FRAME_SOURCE_ENTRY`, the function `nxs_frame_source_entry`, which answers a pointer to the table `nxs_frame_source`. The table holds `major` and `minor`, the NXS release that built the library, then `load`, `open`, `next`, `copy`, `close`, `release`, `planes`, `share`, `adopt` and `drop`. `load` takes `data_dir` once, at `nxs_frames_load`, and a library that reads no data leaves it NULL.
* `open(record, format, session, why)` takes the link's record and the format the opener picks. It answers 0 with the session set, or the positive errno `nxs_frames_open` reports. Where a part of its capture stack refused, the library writes that part's line into `why`'s `reason`. `next`, `copy`, `release` and `planes` answer as the functions of their names do, and `close` ends the session.
* A library whose buffers hold no image of a session's format leaves `planes` NULL.
* The table carries no revision of its own: its layout is the release's, and libnxs loads a library of its own `MAJOR.MINOR`.
* The table is 128 bytes, with `release` at 48, `planes` at 56 and `share`, `adopt` and `drop` at 64, 72 and 80. A frame library ships with the `libnxs` of its build. The table's size is read at that build, and no reader of the table accepts another build's size.
* `nxs_frames_load`, `nxs_frames_open`, `nxs_frames_attach`, `nxs_frames_next`, `nxs_frame_copy`, `nxs_frame_release`, `nxs_frame_planes_of`, `nxs_frame_share`, `nxs_frame_bytes`, `nxs_frame_origin_of`, `nxs_frames_close`, `nxs_frames_last_refusal` and the table `nxs_frame_source` are the frame interface of release 1.3. Each keeps its signature. `nxs_frames_open` returns once its session is armed, so the first frame a capture delivers reaches `nxs_frames_next`.
* `Frames.h` holds `nxs::cam::Frames`, the C++ reader of a link's frames over `nxs_frames_open`, `nxs_frames_next`, `nxs_frame_release` and `nxs_frames_close`.
* Release 1.3.0 makes `nxs_capture`, the capture facts 1.2.0 previewed, a link's capture record of 2048 bytes. Its head holds `port` and `link`, then `bus` and `camera`, 32 bytes each, then `graph`, 128 bytes. `text` follows at byte 256, the record's `key=value` lines as `nxs up` wrote them, NUL-terminated within `NXS_CAPTURE_TEXT_LEN`, 1792 bytes.
* `nxs_capture_of` reads the head's three keys and no other. Every other key but `image` is the frame library's, staged by the host package at `nxs up`, and the library reads it from `text`. A library refuses a record that lacks a key it needs, or carries one it cannot read, with `EINVAL`. `nxs_capture_of` refuses a record past `text`, a NUL in it, or a head key not of its kind with `-EINVAL`.
* Release 1.3.0 removes `nxs_capture_pair`, `nxs_capture_pair_of` and `nxs_frames_open_pair`, which 1.2.0 previewed: a link's part in a synced pair is keys of its record. `nxs_frames_open(record, format, err)` takes the format as its argument. `nxs_frame` stays 48 bytes and carries `format` after `gain`.
* `format` is an `nxs_frame_format`. `NXS_FRAME_MONO8` is one plane of 8-bit pixels, a monochrome sensor's or a colour frame's luma. `NXS_FRAME_RGB8` is one plane of three 8-bit channels a pixel, red first. `NXS_FRAME_NV12` is the luma plane followed by the interleaved chroma plane. `NXS_FRAME_MONO8` is the luma a 1.2.0 session copied.
* `NXS_FRAME_BAYER_RGGB8`, 3, is one plane of the sensor's colour mosaic, red at the first pixel of the first row, each pixel's top 8 bits. `NXS_FRAME_BAYER_RGGB16`, 4, is that mosaic at 16 bits a pixel, little-endian, with the pixel's value in its low bits.
* `nxs_frame_copy` writes the frame's image at `pitch` bytes a row: `pitch × height` bytes of MONO8, MONO16, RGB8 or a Bayer format, `pitch × height × 3 / 2` of NV12. `nxs_frames_open` answers `ENOTSUP` for a format the loaded library does not hand out. It answers `EINVAL` for `NXS_FRAME_RGBA8`, an encoded stream's format and a format past `NXS_FRAME_H264`. It answers `EINVAL` too for a head field or a `text` without its end, and a record the library refuses.
* Release 1.3.0 hands each frame to the caller from `nxs_frames_next` until `nxs_frame_release(frames, frame)` or the session's close. The frame's `fd` and image stay whole until then, while later frames land in the session's other buffers. `nxs_frame_release` returns 0, and `-EINVAL` for a NULL argument or a frame the caller does not hold. `nxs_frame_copy` refuses a frame the caller does not hold with `-EINVAL`.
* A session's depth is the frames a caller holds at once. The record states it under `frames_depth`, `NXS_FRAMES_DEPTH_KEY`, else the library's own stands. A depth outside 1 to the library's most refuses the open with `EINVAL`. While the caller holds that many frames, `nxs_frames_next` returns `-EAGAIN` and leaves the capture stack's frames to the stack.
* `nxs_frame_planes_of(frames, frame, out)` fills `nxs_frame_planes`, 64 bytes, with where a held frame's image lies in its dmabuf. `size`, at byte 0, is the dmabuf's bytes, then come `offset[2]` at 8, `pitch[2]` at 16 and `count` at 24, 1, or 2 for NV12. A consumer lays the image out from these fields, never from the frame's `pitch`, which is the copy's.
* `memory`, 16 bytes at 28, names the device memory the frame's buffer is, as a pipeline's caps name it, empty where the library names none. `descriptor`, at 48, points to that memory's descriptor, `descriptor_size` bytes at 56, the caller's until the frame's release. It is NULL with an empty `memory`.
* `nxs_frame_planes_of` returns 0, and `-ENOTSUP` for a frame whose dmabuf holds no image of its format. The copy converts or unpacks such a frame, or the library hands out no dmabuf. It returns `-EINVAL` for a NULL argument or a frame the caller does not hold.
* `bus` and `graph` name the port's bus and its graph image, and `camera` the link's camera block there, `B.camera`. A frame library writes V4L2 controls and commits nothing. A session's own exposure loop writes the camera's controls on its subdevice node. Behind an NXS Pod the kernel driver commits them at the door. On a head with no NXS Pod a consumer's taker commits them (`nxs_camera_events_open`), the camera node's or `nxssrc`'s.
* `image` names the personality image of a head with no NXS Pod, a file beside the port's graph image. A host that gives such a head a passive node writes it, a SiMa Modalix. It is the camera family's key, and `libnxs-camera` alone reads it. Its build must be the one the camera block names.
* `passive=1` names a link of a port whose NXS Hub's bus another node masters, an NXS Module. The host writes neither the exposure nor the gain there, and the record names no `image`. Any value but a whole `0` reads as passive, one that does not read included. `ae_lock` keeps its own meaning beside it.
* Release 1.3.0 adds a camera link's capture file, which `nxs compose` writes into each generation it records as `capture/<port>-<link>`. Its `key=value` lines are what a consumer opens the link by, beside the capture record. `port` and `link` name the record, and `camera` the link's camera. `format` is the encoding the host hands the camera's part out in, `rgb8` or `mono8` among them.
* `frames` and `frames_data` name the host's frame library and its data directory, as `nxs_frames_load` takes them. `resource` is the link's resource row in the port's graph image, the row of the Context's `down` bits the link reads. A file without `port`, `link`, `format` or `frames` is refused, another key it lacks reads as none, and it carries no capture id.
* A host whose receiver takes no stream an output already runs adds the port's output restart. `bus` is the port's bus. `graph` and `images` are the port's graph image and the directory of the images its schedules run, relative to the file. In a generation they read `../roots/<port>.nxs` and `../files`. `runner<n>` names each runner library the families registered by its whole path, `<n>` counting from 0 in the order they registered. `output_off` and `output_on` are the image's schedules that close and open the output, and `restart_ms` the wait for a session's first frame.
* A consumer whose first session has no frame by `restart_ms` loads each runner library the file names (`nxs_runners_load`). It then runs `output_off`, then `output_on`, once, through `nxs_graph_run`. Both run with no Context and no owner, under one hold of the bus's lock. Under that hold it reads the port's restart mark, `capture/<port>.restart` in the state store, and rolls nothing where the mark is past its session's open. `nxssrc` does so. A second silence of `restart_ms` and four frame periods ends its stream with `nxs up <port>` as its step.
* A file with `restart_ms` and no `output_off` or `output_on` names a port whose output no consumer restarts. Its gate runs a step of the owner's block, or the image has no gate. `nxssrc`'s line at the stream's start then ends `, no output restart`.
* A host whose receiver wants the lanes at rest at a channel's start adds the link's lone start beside the same gate keys. `stream_block` is the link's camera block in the graph image, `stream_entry` the entry its set reports under, and `stream_row` its stream row. `park<n>_link`, `park<n>_block` and `park<n>_row` name each other camera link of the port with a stream row, which the start parks. `<n>` counts them from 0 in the port's link order. `settle_ms` is the lanes' rest after each switch of the gate. A file names the lone start only with the gate, the three stream keys and `settle_ms`.
* The Argus library needs `camera_id` and `sensor_mode`, the capture node's index and its mode's row in the port's table. It takes `width` and `height`, `bit_depth`, `fps_num` and `fps_den`, and `exposure_min_us` and `exposure_max_us`, the stack's own where the record states none. On a synced pair's link, and on a free-running link a declared gain and exposure hold, it takes `ae_lock` and a held `gain_db`. A passive record locks the exposure and the gain as `ae_lock` does. It also takes the two lines the Jetson host package adds for it, `isp_gain_unity` and `isp_filters_off`. A setting the stack refuses refuses the session.
* A taken `set` of `exposure` on a link a declared gain and exposure hold in free run writes the record's window again at its value. The next `nxs compose` writes the declared window.
* The Argus session takes the capture stack's sensor mode whose size and `bit_depth` are the record's and whose frame range holds the record's rate. Of two such modes it takes the one at `sensor_mode`. Where the stack states none, it refuses the session with `ENODEV`. `nxs_frames_last_refusal` then holds one line that names the size, the depth and the rate.
* `fps_num` and `fps_den` are the rate the link came up at. A `set` of `fps` on the running link leaves them as they are, and the frames' stamps carry the new rate. On a link whose head takes the frame sync's pulse it is the pulse's rate. That link's record adds `frame_ns`, its trigger frame, which the Argus session's frame duration takes. A head that takes no trigger free-runs on a synced port, and its record is a free-running link's.
* The Argus library takes `frames_depth`, 4 by default and 8 at most, and its ring keeps two buffers more. A thread of the session takes each frame from the stream, whatever the caller does. The video image compositor converts the frame into a buffer the caller neither holds nor has yet to take. That frame then waits for the caller, and a newer frame replaces it. A caller that falls behind loses the replaced frames, and their indices are skipped. The link's captures never stop for a caller.
* An Argus session hands fresh frames. A read that finds the stream's queue of 8 frames full drops the queued frames, and the reads go on from the next capture. The dropped frames' indices are skipped. A session's first read drops the frames queued before it the same way. A burst short of a full queue goes out whole. A process stopped longer than eight frame periods gets no frame captured before it came back.
* The Argus library takes `capture_run`, the run of nvargus-daemon that numbered `camera_id`. It refuses the open with `ESTALE` while another run of the daemon runs, since the number may name another camera then. It takes `capture_turn`, a lock file, and holds its lock from a session's open until the session's first frame or its close. One Argus session therefore opens at a time on the host, and the sessions of one process share one hold. A signal whose handler does not restart calls ends the wait for the lock, and the open returns `EINTR`.
* An Argus frame's `fd` is the dmabuf of a pitch-linear NV12 buffer, MONO8 its luma plane. For an NV12 or a MONO8 session `nxs_frame_planes_of` names the planes and the memory `NVMM`, with the frame's `NvBufSurface` as its descriptor. An RGB8 session's buffers are RGBA, so `nxs_frame_planes_of` answers `-ENOTSUP` there.
* Release 1.3.0 adds `nxs_frames_attach(port, link, memory, err)`, which attaches to the frames a link's owner serves. The owner is the one process that holds the link's capture session. It is the camera node `nxsd` or `nxs-camera` starts. The call opens no session.
* `nxs_frames_attach` connects to the link's frames socket, `<state store>/frames/<port>-<link>`, a local sequenced-packet socket of mode 0660 in the store's group. It never waits for the owner. It returns the session once its connect succeeded and it asked for a seat of `memory`. A connect that succeeds means a starter serves the link, whether or not an owner runs this second.
* `memory` is an `nxs_frames_memory`: `NXS_FRAMES_COPIES` 0, each frame a copy in shared memory, or `NXS_FRAMES_DEVICE` 1, each frame the owner's device buffer.
* `nxs_frames_attach` returns NULL with `*err` set to `ENOENT` where nobody serves the link. That includes a host with no sequenced-packet socket and a socket path too long to bind. It sets `EBUSY` where a lone consumer of another process holds the link. It sets `EACCES` where the socket refuses the process. It sets `EINVAL` for a `memory` it does not know, a NULL argument or a name the tool does not write. `ENOENT` alone means the caller may open the link alone, and a refused attach never does.
* `nxs_frames_last_refusal` also holds the line of the thread's last attach, and the line that ended an attached session. Every such line opens with `<port>/<link>: `. Its `reason` holds 128 bytes, so a lone holder's line carries its first line alone, `cam0/A: a GStreamer pipeline (pid 5120) holds the link's capture session alone`. A consumer says the next step after it, `  - end it: the link's owner, where the declaration draws one, then serves every consumer (nxs-camera cam0 A where nxsd is stopped)`.
* On an attached session `nxs_frames_next` asks the owner for the newest frame the seat has not had. A device seat holds two frames at a time and a copy seat one, the window the owner states. It answers `-EAGAIN` while the caller holds its window. It answers `-ETIMEDOUT` at its bound while no owner serves the link, and has no bound of its own past it.
* An attached `nxs_frames_next` answers `-ESTALE` once each time the owner's stream arrives, the first time included. The stream's size, format and timing may have changed, and the caller reads the link's timing again. A frame of an earlier stream stays readable until its release, and its release goes to nobody.
* An attached `nxs_frames_next` answers `-EPIPE` once nobody serves the link any more. The owner's refusal of the seat ends the session. It answers `-ENOSPC` for every seat of that memory taken, `-ENOTSUP` for no device buffer, `-EPROTO` for another MAJOR. A device kind no loaded library takes, and a stream format this release does not know, end it with `-ENOTSUP` too. The line is `nxs_frames_last_refusal`'s, and every later call answers the same errno.
* An owner whose words are broken ends an attached session with `-EPROTO` too, and no connect follows. Such are a truncated packet, truncated control data and a `SLOT` with no descriptor. A copy seat's `SLOT` whose memory is shorter than it states is one as well.
* A copy seat's frame carries `fd` -1. `nxs_frame_copy` copies it from the owner's copy of the frame, which a seal keeps from every consumer's write, and `nxs_frame_planes_of` answers `-ENOTSUP`.
* A device seat's frame is the owner's buffer. Its `fd` is the descriptor this process received, lent until the frame's release, and the caller never closes it. `nxs_frame_planes_of` names the buffer's planes and its kind. For a kind it names the import this process's frame library made as the descriptor. `nxs_frame_copy` reads no pixels and answers `-ENOTSUP`.
* A device seat of a kind, `NVMM` on a Jetson, needs the host's frame library loaded in the consumer's process first (`nxs_frames_load`). The process opens nothing with it. A Jetson colour link's device buffers are RGBA, so their frames carry `NXS_FRAME_RGBA8`. A SiMa Modalix owner serves copies alone, and a device seat there ends `-ENOTSUP`, its line ending `take a copy seat`.
* `nxs_frames_close` of an attached session leaves its seat, and the owner takes back the frames it held. `nxs_frame_release` gives one held frame back to the owner.
* On a host whose capture files name a lone start, `nxs_frames_close` also ends the link's part in the port's start. It takes the port's bus for that, and waits up to 1 s where another program holds it.
* Release 1.3.0 adds `NXS_FRAME_RGBA8`, 5, one plane of four 8-bit channels a pixel, red first, the fourth unused. Its name is `rgba8`. Only a shared device buffer and an attached device seat's frame carry it, and `nxs_frames_open` refuses it with `EINVAL`.
* Release 1.3.0 adds `NXS_FRAME_MONO16`, 6, one plane of 16-bit samples, little-endian, a depth picture's for one. A session may open in it, and no shipped frame library hands it out, so each answers `ENOTSUP`. A host's frames input carries no MONO16 stream.
* Release 1.3.0 adds `NXS_FRAME_MJPEG`, 7, and `NXS_FRAME_H264`, 8, the encoded stream a device's output carries. They name the `format` of a device's output row. No pitch-linear frame holds one, and `nxs_frames_open` opens no session in either and answers `EINVAL`.
* An attached copy seat takes an encoded stream from a block that encodes. Each frame's size changes, so `nxs_frame_copy` writes the bytes `nxs_frame_bytes` reads.
* Release 1.3.0 adds `nxs_frame_bytes(frames, frame, bytes)`, which reads the bytes of a frame's image into `*bytes`. A raw format's follow from the frame's `format`, `pitch` and `height`. An attached copy seat reads an encoded frame's from its owner.
* `nxs_frame_bytes` returns 0, and `-ENOTSUP` for a frame whose size its session does not state. It returns `-EINVAL` for a NULL argument, and on an attached session for a frame the caller does not hold.
* Release 1.3.0 adds `nxs_frame_origin_of(frames, frame, realtime_ns, number)`, which reads the camera frame a held frame is. `*realtime_ns` is the stamp on `CLOCK_REALTIME` the camera node published the camera frame at. `*number` is the camera frame's number.
* A link's owner names its own frame. An encoder's output names the camera frame it encoded, so an encoded frame's stamp equals the raw topic's. A camera frame the encoder did not take is a gap in the numbers.
* `nxs_frame_origin_of` returns 0, and `-ENOTSUP` on a session that is not attached or for an owner that names no stamp. It returns `-EINVAL` for a NULL argument or a frame the caller does not hold.
* `NXS_FRAME_FORMAT_LAST` is the last format of `nxs_frame_format`, `NXS_FRAME_H264` in release 1.3.0. An attached session ends with `-ENOTSUP` on a stream format past it.
* Release 1.3.0 adds `nxs_frame_share(frames, frame, out, blob, size)`, which describes a held frame's device buffer for another process. The frame's `fd` is the descriptor the caller sends beside the record. It fills `out` and writes the kind's blob into `blob`, `size` bytes, `NXS_FRAME_BLOB_MAX` for any library, 1024.
* `nxs_frame_share` returns 0, `-ENOTSUP` for a frame whose buffer cannot cross and on an attached session, and `-ENOSPC` for a blob past `size`. It returns `-EINVAL` for a NULL argument or a frame the caller does not hold. Where the library exports no `share` and the frame's planes name no kind, `out` holds a plain dmabuf's planes. The blob is then empty.
* `nxs_frame_shared` is 64 bytes. `size`, at byte 0, is the dmabuf's bytes, then come `offset[2]` at 8, `pitch[2]` at 16 and `count` at 24, 1, or 2 for NV12. `memory`, 16 bytes at 28, is the device memory's kind, empty for a plain dmabuf. `format` at 44 is the `nxs_frame_format` the buffer holds, which may not be the session's. `blob_size` at 48 is the bytes of the kind's blob, 0 for a plain dmabuf, and 12 zero bytes end it.
* The table's `share`, `adopt` and `drop` cross a device buffer of a kind to another process. A library whose buffers are plain dmabufs, or that hands out none, leaves all three NULL. A library with a kind fills all three. `share` answers as `nxs_frame_share` does.
* `adopt(fd, shared, blob, out)` runs in the other process, which opens no session. It takes `fd` as that process received it, the shared record and its blob. It fills `out` with the planes, the kind and an import of the process's own. It answers 0 or a negative errno.
* `adopt` takes `fd` whatever it answers. `drop(adopted)` releases everything an adopted buffer holds, `fd` among it. An `adopt` that fails closes `fd` itself where its import did not, and libnxs never closes a descriptor it handed to `adopt`.
* The Argus library's `share` names an RGB8 session's buffer `NXS_FRAME_RGBA8`, one plane, and an NV12 or a MONO8 session's buffer NV12, two planes. Its kind is `NVMM`, and its blob is the buffer's map parameters. Its `adopt` imports them in the consumer's process as an `NvBufSurface` of the process's own, and the import owns the received descriptor. The Modalix library leaves the three entries NULL.
* Release 1.3.0 adds `nxs_frames_last_refusal(out)`, the refusal of the calling thread's last `nxs_frames_open` as the library named its part. Its `reason` is empty where the library named none, where libnxs refused the open itself, and after an open that succeeded. `nxssrc` and the camera node print that line in place of the errno's text.
* On a SiMa Modalix the frame library is `libnxs-modalix.so`, which the Modalix host package's wheel carries and which links SiMa's `libcamera.so.0.7`. A colour session runs the ISP under SiMa's own 3A, its IPA `ipa_modalix.so` hosted on the session's ISP context. A monochrome session keeps each raw pixel's top 8 bits and runs the library's exposure law. Both write the camera's V4L2 controls, except on a passive record.
* A Modalix session takes the image of the channel's part: `NXS_FRAME_RGB8` or `NXS_FRAME_NV12` on a Bayer channel, `NXS_FRAME_MONO8` on a `Y10` one. A colour session reads the camera's tuning file from the data directory the host package hands `nxs_frames_load`, which `nxs up` writes. The other image is refused `ENOTSUP`, as is a colour session without a data directory.
* A Modalix frame the ISP has no preset for is refused `ENODEV`, and the library's line names the ISP. A channel of another depth than RAW10 is refused the same way, its line naming the node.
* The Modalix library needs `camera_id`, `width` and `height`. Its writer runs where the record names `subdev`, the camera's subdevice node, and converts the node's lines by the node's own line. A colour session needs that node and `tuning_file`, the camera's tuning file in the data directory. A record without `tuning_file`, or one naming a file outside the directory, is refused `EINVAL`. A colour session whose node does not open, or whose record names no `subdev`, is refused `ENODEV`, as is a camera SiMa's IPA refuses. A colour session takes `fps_num` and `fps_den`, the declared rate it holds the IPA's frame duration to, 30 fps without them.
* A monochrome session whose node does not open streams without its law, and one line names the node and the errno. A monochrome record that names `camera` and no `subdev` runs no law either, and one line names the camera. The writer takes `exposure_min_us` and `exposure_max_us`, and `gain_min_mdb` and `gain_max_mdb`, within the node's ranges. The law takes `fps_num` and `fps_den`, the rate its steps follow.
* The Modalix writer writes nothing on a link whose `ae_lock` is not `0`, since the executor's tick is the one source of a follower's gain. On another link it writes the gain, and the exposure unless `exposure_min_us` equals a non-zero `exposure_max_us`. On a colour link it writes what SiMa's 3A asks within those ranges, and the gain range the IPA takes ends at 48 dB. A colour link `ae_lock` holds tells the IPA to follow the door's exposure and gain.
* A Modalix link the writer writes nothing on opens and streams. A passive record opens no writer and says no line, and its colour session runs the ISP with no IPA. An operator's `set` of the exposure or the gain on a link the writer writes is refused (§9).
* The Modalix record names its own path in `record`. The writer reads that file before each write for the window it may write in. A file that does not read leaves the last answer. Each step also reads the controls in effect, so a value another handle wrote is the one the writer starts from.
* The Modalix library takes `frames_depth`, 2 by default and 4 at most. A Modalix frame carries no dmabuf: its `fd` reads -1, and `nxs_frame_planes_of` answers `-ENOTSUP`.
* A Modalix frame carries the exposure and the gain the camera node took, in whole lines and on the gain's step. A frame of a session with no writer carries `exposure_ns` 0 and `gain` 1.0, where 0 means the host does not know the exposure. Under the trigger pulse, `triggered=1` with a pinned window, it carries the pinned exposure. On a follower link it carries the gain the tick's last copy committed. The door's driver runs that commit and reads the rows again after it, so the gain control follows `LIVE`.
* On a `linux` host, a Linux host no other host package claims, the frame library is `libnxs-v4l2.so`, which the Linux host package's wheel carries. A session takes a plain V4L2 capture node's raw frames and runs no exposure loop. It hands out `NXS_FRAME_BAYER_RGGB8` and `NXS_FRAME_BAYER_RGGB16` on a Bayer node whose mosaic opens with red. It hands out `NXS_FRAME_MONO8`, each pixel's top 8 bits, on a monochrome node. Every other image is refused `ENOTSUP`, as is a Bayer node of another order. A buffer the driver flags in error is no frame, and the frames' sequence keeps its gap.
* The V4L2 library needs `capture_node`, the node's device path, and `width` and `height`. It takes `bit_depth`, the camera's bits a pixel, else the node's pixel format names them. A node's lines hold one byte a pixel, a 16-bit container a pixel, or CSI-2 packed RAW10. A packed pixel format's lines unpack as packed RAW10. For any other format the line's length picks the layout. Its frames carry the node's buffer stamp and sequence, and `exposure_ns` and `gain` read 0.
* On a `linux` host the host layer's `up` writes each link's record after the links come up, with `frames_depth` 4. Its `capture_node` is the node a declaration pins in the host's row `<output>_node`, `cam0_frames_a_node` for link A on `cam0`. Where none is pinned, it is the capture node the driver of the subdevice at the link's address registers under its device. A link with neither stops `nxs up` in one line that names the row.
* The V4L2 library takes `frames_depth`, 4 by default and at most, so four of the node's eight buffers stay queued. `nxs_frame_planes_of` names one plane at the node's pitch where the buffer holds the session's image: 8 bits a pixel, or a 16-bit container for `NXS_FRAME_BAYER_RGGB16`. It answers `-ENOTSUP` where the copy unpacks the pixels, packed RAW10 among them.
* Release 1.3.0 adds the port Context after `nxs_graph_set` (§6.15). Its struct is `nxs_context_record`, the 64-byte head laid out as `ContextField`, with `parked` at byte 4, `count` at byte 5 and `down` at byte 7. Its enum is `nxs_context_verdict`, with `NXS_CONTEXT_PARKED` 5. The handle `nxs_context` is opaque. A resource's state is its `down` bit and its readiness value in its block's slice.
* `nxs_context_open(port, err)` opens the record the owner's store keeps for the port, or a fresh one. A NULL `port` opens a Context in RAM that no store keeps. A refused open sets `*err` to the positive errno, as every constructor does, `EINVAL` for a name of 16 characters or more. `nxs_context_read(ctx, out)` copies the head out, and `nxs_context_close(ctx)` releases the handle and leaves the record in the store.
* The slices arrive beside it. `nxs_context_slice`, 32 bytes, is laid out as `ContextSliceField`, with the enum `nxs_context_slice_state`. Its `count`, at byte 5, says how many values the slice holds. `nxs_context_read_slice(ctx, block, out)` copies the slice of the block of that index out. It refuses a block past `NXS_CONTEXT_SLICES`, 32, with `-EINVAL`.
* The policy entries arrive with them. `nxs_context_policy`, 16 bytes, is laid out as `ContextPolicyField`, with `fails` at byte 3 and its flags `nxs_context_policy_flag`. `nxs_context_read_policy(ctx, index, out)` copies one entry out and refuses an index past `NXS_CONTEXT_POLICIES`, 32, with `-EINVAL`. An owner reads a program its port look is due to run from an entry flagged `NXS_POLICY_DUE`.
* `nxs_port_status(bus, image, image_len, env, ctx, report)` runs every block's status program once into its slice and keeps the Context. It returns the first failing program's errno, which `report` names, and `-EINVAL` for a NULL `ctx`.
* `nxs_port_mark(ctx, bus, verdict)` is the owner's own write of the port's verdict, `NXS_CONTEXT_NONE` or `NXS_CONTEXT_PARKED` after a park. It takes the lock of the bus at the path `bus`, unless the calling thread holds it, and reads the record the store keeps. It sets the verdict over that record, so the Context has one writer at a time and an executor's later write keeps the mark. Any verdict starts every slice read before it over. It refuses a Context no store keeps, or a verdict past `NXS_CONTEXT_PARKED`, with `-EINVAL`.
* The mark starts the slices of a resource parked by its count over as well. A block that was silent at the mark then ends no park by answering. The other events that end a count's park still end it.
* `nxs_port_park(ctx, bus, resources)` is the owner's park of resources of a port, a bit per resource row. It sets the bits in the head's `parked` and `down` under the bus's lock, as `nxs_port_mark` writes. The tick then runs no program of a parked resource, and a bring-up skips its steps.
* On an NXS Module a park asked from a callback of a tick, a bring-up or a status pass waits 10 s. That call holds the bus, and the park then answers `-EBUSY`. A bring-up with every resource parked is refused with `-ENODEV`. It refuses a Context no store keeps with `-EINVAL`.
* `nxs_port_unpark(ctx, bus, resources)` ends the owner's park of resources, a bit per resource row. It clears the bits in the head's `parked` under the bus's lock. Each resource it ends stays down until a bring-up or its join brings it up. It refuses a Context no store keeps with `-EINVAL`.
* `nxs_graph_up2(bus, image, image_len, env, ctx, report)` brings a port up by the per-resource policy and writes the verdict into the Context. A failed step of a resource takes it down, and the run goes on with the other resources. A port no resource of which comes up is refused with the last resource's errno. A bring-up that passes ends with one read of each readiness holder. So a set or a cells read right after it finds the resources in reach.
* `nxs_graph_run(bus, image, image_len, env, ctx, schedule, resource, report)` runs one schedule by its index. With `resource` `NXS_GRAPH_NONE`, 0xFF, it runs every step. Else it runs that resource's steps and the steps of no resource, and leaves the Context's resources as they are. An owner runs the `gate-off` and `gate-on` schedules this way around a capture consumer's start, and finds a schedule by its name in GRAPH\_SCHEDULES. A NULL `ctx` runs in a Context in RAM. It returns `-ENOENT` for a schedule or a resource the image lacks, and `-ESTALE` for the Context of a port up on another image.
* `nxs_graph_set(bus, image, image_len, env, block, entry, param, value, report)` sets one parameter of the block of that index, outside any schedule. A camera block, a `door` or a `camera` one, commits the row as its own kind runs. A `vm` and an `owner` block take no set, `-ENOTSUP`, and `entry` names the step a failure reports. A package's set takes the bus's lock unless the caller's thread holds it, and returns `-EBUSY` for a bus another program holds past the wait.
* `nxs_graph_run_program(bus, image, image_len, env, ctx, block, program, args, num_args, report)` runs one GRAPH\_PROGRAMS row outside any schedule. It names the row by its block's name and its own, and runs the row's entry, or the row's schedule for its resource. Each `nxs_graph_arg`, a parameter index below 16 and its value, stages last in every step of that block. A `vm` block keeps nothing of the run, and a package's block sets each argument as `nxs_graph_set` does. An in-process frame library sets a camera's exposure this way.
* `nxs_graph_run_program` returns `-ENOENT` for a block or a program the image lacks. It returns `-EINVAL` for a bad argument and `-ENOTSUP` for arguments to an `owner` block.
* `nxs_graph_read(bus, image, image_len, env, block, param, value, report)` reads one parameter of one block as the block holds it now. A `door` block's value is the live cell of that row, read from the camera door. A `camera` block's is the live cell its engine paints on the block's image and record. A `vm` block's is its status program's values on that parameter, run once outside the port's Context and assembled whole. It returns `-ENOENT` for a block the image lacks or a parameter no value names, and `-EINVAL` for a parameter past 16. It returns `-EBUSY` for a bus another program holds past the wait.
* `nxs_port_tick(bus, image, image_len, env, ctx, now_us, report)` is the executor's tick at `now_us`, the owner's monotonic clock in microseconds. It reads every block in reach and takes down a resource whose readiness reads clear. Then it runs the programs whose event holds, skipping one entry of a block out of reach, with one status read after them. It returns 0, or the errno of the last program that failed.
* A program the tick runs whose own block ends it `-NXS_EREFUSED` parks its resource, as `nxs_port_park` does. The verdict reads `NXS_CONTEXT_REFUSED` once the tick takes the last resource down, and a refused port ticks nothing. The tick returns `-ESTALE` for a Context of another boot or of an image other than `image`. The calls that take a Context refuse a NULL `ctx` with `-EINVAL`.
* Between its reads and its programs the tick copies each value connection's producer value into its consumer's input. An input `gain_in` sets its block's `gain`, and a block whose `gain` holds the value already takes nothing. A camera door commits the row the input names. A `camera` block, a head with no NXS Pod, commits nothing, and its input answers 0. Its gain is the host package's `gain_in` program's, and a host package without one leaves that gain alone. An owner's block takes it through `owner` while the program's resource is up.
* Release 1.3.0 adds the root, `nxs_root.h` of `libnxs`. A root keeps one port's parsed graph image, its executor, its Context and the report of its last request across calls. Its machine decides the port's next work from events, and its only period is `NXS_ROOT_TICK_US`, 500,000 µs. A program that owns a port's bus opens one root for the port, on a Linux host and on an NXS Module alike. Its seven calls are `nxs_root_open`, `nxs_root_image`, `nxs_root_step`, `nxs_root_request`, `nxs_root_report`, `nxs_root_read` and `nxs_root_close`.
* `nxs_root_open(name, bus, env, err)` takes a root from the pool and opens the Context `name` in the owner's store, with the last report the store keeps. It runs nothing, so a port up on the wanted image stays up. `name` holds 1 to 15 characters. The root copies `env` and reads none of its `abort`. A refused open returns NULL with `*err` set to `EINVAL`, `ENOMEM` for a full pool or `EBUSY` for a root of that name open already. A Linux host keeps up to 16 roots open.
* A root opened on a Context of this boot that an `owner` block's step refused finds `NXS_ROOT_BRING` due at its first step. The owner's process started again, as the owner's daemon does after an install, so its step may serve now. The open's bring-up runs once, and a refusal after it waits for an event.
* An NXS Module keeps the roots its firmware's build states, 0, 1, 2 or 4. A build that states no root answers every `nxs_root_open` with `ENOMEM`. A build that states no executor outside its roots answers each call that runs on a bus and an image with `-ENOMEM`. Those are `nxs_graph_up`, `nxs_graph_up2`, `nxs_graph_run`, `nxs_graph_set`, `nxs_graph_run_program`, `nxs_graph_read`, `nxs_port_tick` and `nxs_port_status`. `nxs_graph_info` and the name lookups answer on either build, and a build states roots or executors or both.
* `nxs_root_image(root, image, len)` sets the image the root wants, up to 32768 bytes, and parses nothing. A new CRC-32 ends the run in hand at its next step, and NULL with 0 clears the wanted image. The root reads the bytes it parsed in place, until the snapshot's `parsed_crc` names another CRC or the root closes. The owner may rewrite the buffer in place when its next calls are `nxs_root_image`, then the UP request. It returns `-EINVAL` for a NULL root, a NULL image with a length, or a length past 32768.
* `nxs_root_step(root, now_us, next_us)` runs the one work the machine finds at `now_us`, the owner's monotonic clock in microseconds. A step runs only a work that leaves the port's streams alone: a status pass, the period's pass or one resource's readiness. It returns 0, or a due work as a positive `nxs_root_work`, and `next_us` then reads `now_us`. Else `next_us` reads `now_us` plus `NXS_ROOT_TICK_US`, and a step up to a sixteenth of the period early runs the period's work.
* The period's pass looks, and where the look saw a cause the tick's act runs on that reading in the same step. A readiness read clear is acted on in its step too. The act leaves a join that comes due to the owner.
* A refused port's status pass reads the refusal's block and each readiness holder alone, one transfer each, under one hold of the bus. It then reads every block of each watched link, one transfer each. A link is watched while its join's count parks it, its lock reads set and its park is not spent. It does so from the first pass of a root opened again, since no status pass looks. A parse calls `find_image` for each readiness holder that runs a `vm` program.
* Where the refusal names an `owner` block, the status pass asks that block's readiness through `owner` with `entry` `NXS_OWNER_READINESS`, 255, and no transfer. The owner answers 0 where it serves, `-ENOENT` or `-ENOTSUP` where it names no readiness, and another errno where it does not serve yet. The answer is the block's slice, `READ`, `NONE` or `SILENT`. A pass that reads it `SILENT` and a later one that reads it `READ` is a rise, as for any block, and makes `NXS_ROOT_BRING` due.
* A refused port's status pass says no step of a status program and no probe verdict in the `log` callback. It says one line for each block it reads answering or silent where the pass before left it otherwise: `nxs-hub-cam1: does not answer`, then `nxs-hub-cam1: answers`. A pass that reads the port as the pass before read it says nothing.
* A status pass or a period's pass that cannot hold the bus within 10 s reads nothing and leaves the Context as it was. It counts no rise, no clean pass and no silence, and the next period's pass runs. A missed status pass keeps the readings before it as the baseline of the next rise.
* A step parses the wanted image before it decides, where the root holds no parse of it. It does so on a Context of this boot on that image that reads `UP`, `DEGRADED` or `REFUSED`. The parse makes no transfer, and the step then runs its one work. A parse that fails there leaves the Context `REFUSED` on the wanted CRC-32, runs no work and returns 0. The next step decides.
* A due work reconfigures the port. `NXS_ROOT_BRING`, 6, is a bring-up, which ends the parks a join's failures made where the image is new. `NXS_ROOT_REJOIN`, 7, is one resource's join, and `NXS_ROOT_DUE`, 8, the programs due for the owner, then a bring-up. The owner stops the port's consumers, then runs it with `nxs_root_request`. Each step decides the due work again, so it drops once its cause is gone.
* A step whose readiness read fails makes nothing due and returns that read's errno, and the next period reads again. A step returns `-EINVAL` for a NULL root or `next_us`.
* `nxs_root_request(root, asked, out)` waits its turn behind the work in hand and the requests before it, then runs on the caller's thread. `nxs_root_asked`, 16 bytes, names the work. `NXS_ROOT_UP`, 1, ends every park and brings the port up, and `NXS_ROOT_PARK`, 2, runs the PARK programs, then parks the port. `NXS_ROOT_RUN`, 3, runs one schedule, or one resource's steps of it. `NXS_ROOT_SET`, 4, sets one parameter and answers the value in effect, read after the commit. `NXS_ROOT_CELLS`, 5, reads up to `NXS_ROOT_MAX_CELLS`, 16, rows of one cell array.
* A RUN of a program that holds the port, such as the NXS Hub's reset, leaves the verdict `NXS_CONTEXT_NONE`. The next step then names BRING due.
* A PARK that parks the port keeps no slice, and `nxs_root_read` then shows every slice `NXS_SLICE_NONE`. A RUN that leaves the verdict `NXS_CONTEXT_NONE` keeps only the slices of a resource parked by its count, a readiness holder's aside.
* A join that `NXS_ROOT_REJOIN` runs and that fails takes its resource down. In the same request it runs the due programs that watch that fall, such as the NXS Hub's `recover` of the link. A park the join's count makes lands after them. So a link's `recoveries` reads one more after each such failed join where its `recover` comes due.
* A count's park that stands on a silence ends in the step that reads the answer of a link block that read `SILENT`. The snapshot's `parked` reads clear in that step. On an up or degraded port a step names `NXS_ROOT_REJOIN` after the join's debounce, about 5 s later. On a refused port the answer is a rise. That step names `NXS_ROOT_BRING`, or `NXS_ROOT_DUE` where a program that holds the port is due, and the bring-up takes the link.
* The asked record's `resources`, byte 12, names resources for UP, a bit per resource row, and 0 names the whole port. On a port up on the wanted image, each named resource that is down then loses its park and joins. The others stay as they are. A bit past the image's rows answers `-ENOENT`. `nxs up <port>/<link>` names its link's resource there.
* `nxs_root_ended`, 1024 bytes, holds `rc`, `count` and `values` at bytes 0, 4 and 8, then `report` at 72 and `record` at 472. `record` is the Context's head after the work. A SET fills `values[0]` and `count` 1. Where the read after its commit fails, `count` reads 0, the set stands and `report` names the read. The call writes `out` before it returns and keeps no pointer to `asked` or `out`.
* The request returns 0, else a negative errno. It answers `-EINVAL` for a kind or a field out of range, and `-ENODATA` with no wanted image. It answers `-ENOENT` for a schedule, block or resource the image lacks. A due work the last step did not name answers `-EALREADY`, and a request a close came before answers `-ECANCELED`.
* A SET or a CELLS right after a bring-up or a join answers with no step between. A SET or a CELLS on a block of a parked resource answers `-ENODEV` with no transfer. On a port that reads `UP` or `DEGRADED`, so does one on a block out of the tick's reach. Any other answer is the executor's errno, `-ENOTSUP` among them for a block whose runner serves neither.
* `nxs_root_report(root, resource, silent)` sets or clears one resource's silent bit, once per silent episode of its stream. While the port runs and the resource is up, the next step reads that resource's readiness alone, one block. A readiness read clear takes the resource down with no join and no abort, so no failure counts toward a park. The programs that watch the fall run in that step. A readiness read set makes the resource's join due, and a bring-up where it is the last resource up.
* That one read shows every resource whose readiness the holder holds. Each other up resource it shows clear goes down in the same step, as the reported one does. So `nxs_root_read` shows the other link of an NXS Hub in `down` after a READY that read its lock clear.
* A report made after `nxs_root_image` and before the root parses the image is kept, and the first step that parses reads it. On a port up on the wanted image, `nxs_root_image`, `nxs_root_report`, then the first `nxs_root_step` reads that resource's readiness in that step. It returns `-EINVAL` for a NULL root, a resource of 8 or more, or one past the parsed image's rows. It returns `-ENODATA` with no image wanted.
* `nxs_root_read(root, out)` copies `nxs_root_snapshot`, 2048 bytes, under the root's mutex, with no hold of the bus and no turn. It names the work in hand, the due work and its resource, the waiting works and the silent bits. It names the wanted and the parsed image's CRC-32 and `refused_rc`, the errno that left the port `REFUSED`. It also names the step in hand and how the last `NXS_ROOT_UP`, `NXS_ROOT_PARK` or due work ended. The Context's head, first two slices and policy entries follow.
* The snapshot's times are the `now_us` of the root's steps, since the root reads no clock. `nxs_root_read` returns `-EINVAL` for a NULL argument.
* `nxs_root_close(root)` ends the run in hand at its next step and answers each waiting request `-ECANCELED`. It returns once the work in hand gives its turn back. The store keeps the Context and the last report, a Linux host's at `<state dir>/report/<port>`, 512 bytes, an NXS Module's in RAM. A report of another boot or another MAJOR.MINOR reads as absent.
* Every call but `nxs_root_close` may come from any thread, `nxs_root_step` among them. Steps run one at a time in their turns, and each step's work stamps with that step's `now_us`. The owner passes every `now_us` from one clock. Two steps that overlap may run out of the order of their clocks. The later one then costs at most one extra period's pass and one policy escalation not taken.
* One caller closes the root, once every other call has returned, and no call names the root after.
* `nxs_look.h` is a private header. No program builds against it, and these rules do not cover it.
* `nxs_graph_report` names the failing step by its `schedule`, its index `step`, its `block`, its entry `program` and its `resource`, and `what` names the step's line. `what` holds the whole line, 127 characters at most, at offset 9. The struct takes 400 bytes and `run` sits at offset 140. A resource's readiness is its block's slice in the port Context, which `nxs_context_read_slice` reads after the run.
* `nxs_graph_env.owner(ctx, block, entry, resource, value)` runs an entry of a block the owner runs, its host. A value connection into such a block's input reaches it on the tick. `entry` is then the entry of the block's program named after the input, `resource` that program's resource, and `value` the copied value. `find_image` serves every `vm` block's program, the NXS Hub's among them, and each image a package's runner asks for.
* `nxs_graph_env` carries `find_image`, `owner`, `abort`, `log` and `ctx`, and measures 40 bytes. A run keeps its verdict in the port's Context alone, and a run of a `vm` block stages its block's base staging every time.
* `nxs_graph_find_schedule(image, image_len, name, index)` and `nxs_graph_find_block(image, image_len, name, index)` give the index of the schedule or the block of that name. That index is what `nxs_graph_run`, `nxs_graph_set` and `nxs_context_read_slice` take. Each returns `-ENOENT` for a name the image lacks, `-EINVAL` for a NULL argument, else the errno `nxs_graph_info` returns.
* `nxs_graph_summary` names the image's name, the declaration's digest, its block rows, its resources, its schedules and each schedule's steps, 83 bytes. `NXS_GRAPH_BLOCKS` is 32, `NXS_GRAPH_RESOURCES` 8 and `NXS_GRAPH_SCHEDULES` 32. An image of 32 blocks holds them while its programs fit `GRAPH_PROGRAMS_MAX`, 64, and its trailer 8192 bytes. A port Context follows each program under an event that watches a block, and each program an escalation names. `nxs_graph_info` refuses an image of more such programs than `NXS_CONTEXT_POLICIES`, 32, with `-EBADMSG`. `NXS_EREBOOT`, 1025, is the code the owner returns from a step whose change takes effect at the next boot.
* `nxs_graph_up` keeps its signature and its refusal. It keeps no Context, so any failed step refuses the bring-up with the step's errno, a resource left down included. `nxs_graph_up2` runs such a port degraded instead.
* A run takes the bus's lock for one step at a time and hands it over between steps, so another program's reads land between them. A thread that holds the handle's lock through `nxs_bus_lock` keeps it for the whole run it calls. `nxs_graph_set` takes the lock for a package's block unless the caller's thread holds it. `nxs_graph_run_program` takes the lock per step as a run does.
* A hold that `nxs_bus_lock` takes belongs to the thread that took it, and that thread's calls on the handle pass through it. A call on the same handle from another thread waits for the unlock, and a root's step is such a call. Another thread's `nxs_bus_lock` waits too, and answers `-EBUSY` past its timeout. `nxs_bus_unlock` from a thread that holds nothing answers `-EINVAL`, and the hold stands.
* On a Linux host every transaction of a handle `nxs_bus_open` opened holds the bus's lock, unless the calling thread holds it already. A commit at a door holds it from its first transaction to its last, and asks the door's kernel driver under that hold (§6.4). Release 1.3.0 adds `nxs_bus_note_held(path, held)`. A program that takes the lock files on its own notes the hold on its thread, and that thread's handles pass straight through. A NULL `path` names every bus, and on an NXS Module the call does nothing.
* A handle `nxs_bus_open_scripted` opened names no device, and its lock is the lock of every bus. Release 1.3.0 adds `nxs_bus_bind_lock(bus, path)`, which binds that lock to the device at `path`, and binds nothing on an NXS Module. A caller whose transfers stand for a device another program reaches binds the handle before its first call. The handle then shares the device's lock, and a hold noted for that device covers it. The call returns `-EINVAL` for a NULL handle or a NULL or empty path, and `-EALREADY` for a handle bound already. Every handle `nxs_bus_open` opened is bound already, and `-EBUSY` answers while the handle holds its lock or a window.
* Every `--json` document carries `nxs`, the release it belongs to, `"1.4"`, described by the `surface` schema the SDK ships. A release candidate previews it, and the final release fixes its keys. The schema names every key an object carries, and every object is open: a reader ignores a key it does not know (§2). A key added to an object rides a MINOR, and that release's schema lists it. A renamed or removed key moves the MAJOR. A program reads `nxs` first and refuses another MAJOR.
* The 1.2.0 shape includes these facts. `nxs.h` declares no assembler and no compile entry point: a program compiles a personality with `nxs personality check <path> -o <file>` and passes the image to `nxs_device_upload` or `nxs_run`. `nxs_report` carries 16 run values, the image format's parameter cap. A frame's `timestamp_ns` is the sensor's start of frame on `CLOCK_MONOTONIC`. An NXS Pod in the `rig` document, which `nxs describe --json` prints, carries no `native` field. The `map_check` document's `nxs_pod` is a string, or null for an NXS Camera.
* A Cyphal device is a node in release 1.3's documents. The `type` document takes the `node_id` pin and the device's `outputs` and `readouts`. The `generate` document lists it under `devices`, and its `node` document is the one `describe <node> --json` prints.
* Release 1.3's `generate` document carries no `ports` and no `nxs_pods`. What the scan found reads under `roots`, `nodes`, `resources`, `findings` and `devices`.
* Release 1.3's `rig` document carries each subsystem node of the current declaration under `subsystems`, absent where it has none. Each names its `type`, its inner `nodes` by their expanded names and each outward port under `ports` by the inner end it shows.
* Release 1.3's `rig` document carries the host's clock under `clock`: `synchronized`, `true` or `false` as `timedatectl` reports it ([`nxs-integration-manual.md`](../nxs-integration-manual/) §5.8).
* Release 1.3's `root` document carries each resource of the port Context under `resources` (§6.15). A resource's `state` reads `up`, `down` or `parked`, with `since_ms`, `runs`, `next_ms` and `refusal` where they apply.
* Release 1.3 drops the kind of a block, since a block's ports and rows say what it does. The `kind` key leaves the `type` document and each node of the `rig` document's `graph`. It leaves an NXS Pod's personalities. An NXS Hub that a bare `describe --json` sweeps on a host with no declaration carries `addr`, `id` and `compatible` in place of `kind`. Its `compatible` is absent where no NXS Hub installed on the host claims the id.
* The `generations` document is new in release 1.3. The assets' `manifest.yaml` names each image's execution model under `model`, in place of `kind`.

Release 1.3 names its documents in the kernel's words: a rig, its roots, their resources and their nodes. Each document carries `nxs` and the keys below, and any optional key the schema names.

| Document | Printed by | In place of 1.2.0's | Keys it always carries |
|---|---|---|---|
| `rig` | `describe` | `tree` | `ok`, `declaration` (`path`, `sha256`, `differs`), `resident`, `roots`, `findings` |
| `root` | `describe <port>` | `status` and `presence` | `root`, `owner`, `here`, `ok`, `state`, `resources`, `nodes`, `consumers`, `findings` |
| `node` | `describe <node>`, `describe <nxs-pod>`, `describe <camera>` | the NXS Pod's document and `caps` | `node`, `type`, `declared`, `programs` |
| `type` | `describe <type>` | `describe` | `type`, `product`, `pins`, `ports`, `parameters`, `programs` |
| `generations` | `describe --generations` | the same | `generations`, each with `generation`, `current`, `date`, `declaration` and `roots` |

A root's `state` reads `none`, `up`, `degraded`, `refused`, `reboot` or `parked`. Each of its `nodes` carries `type`, `state` (`read`, `silent` or `none`) and `values` by name. The `graph`, `finding` and `refusal` objects keep their 1.2.0 keys.

A camera's `node` document lists its rows under `report.rows`, in its description's order. Only the camera that `describe` names carries them, so `describe <port>` and the rig document read no door.

Each row names `name`, `kind`, `unit` and `type` in the form `set` takes it. So `gain` reads in mdB, and `fps` is a `double` in frames a second. A range row adds `minimum`, `maximum` and `step`, the camera door's `MIN`, `MAX` and `STEP`. The `fps` row takes the lawful range of the mode the door runs instead. A list row adds `values`, its names where the row reads by name.

The `mode` row's `values` are the modes a `set` takes. Where the port's root follows the mode, those are the modes the generation holds an image of. Otherwise they are every mode of the camera.

Each camera link's rows add `auto_exposure`, the host's image processor's row, which no camera description carries. It reads `on` while a process holds the link's capture session and its loop sets `exposure` and `gain` on every frame. Otherwise it reads `off`, as after a taken `set auto_exposure=off`.

A row's `value` is its `LIVE` cell, read once at the camera door through the port's root under the port's bus lock. It is null where the door does not answer or the port is parked. It is null with no `nxsd` too, since no process holds the port's root.

`read_only` is true for a row no run of the tool sets, and `reason` says why. `note` is the line `nxs <port>/<link> set <row>=<value>` prints now whatever the value, empty where the set takes the row or judges the value first. `control` names the capture node's control the row stands on. Its `factor` turns one unit of the control into the row's `unit`. No host package names a control, so no row carries one.

## 10. Personality authoring

A personality is a Python class, datasheet as code. Class attributes name the bus addresses and identity check (`I2C_ADDRS`, `WHO_AM_I_REG`, `WHO_AM_I_VALUES`) and per-bus communication profiles (§10.2). Methods define `probe()`, `configure()`, and a measure loop. Declared parameters, 16 at most, output fields, 16 at most, and ports, 32 at most, become the descriptors of §6.4, §6.6 and §10.1. The compiler traces the class into VM bytecode and packs it with the descriptors into an NXS image (bytecode ≤ 4096 bytes). Each output field's semantic category (§6.6) is inferred from its field name at compile time, and personalities do not declare it.

Click personalities are generated from a sensor datasheet by the `nxs-generate-personality` skill that ships with the SDK, then compiled and uploaded with `nxs <nxs-pod> run upload`. The authoring reference is [`nxs-click-personalities.md`](../nxs-click-personalities/).

### 10.1 Image format version

The NXS image begins with a 16-byte header, in this order:

* a 4-byte magic, `NXS\0`, the ASCII bytes `N` `X` `S` then a NUL pad, `4E 58 53 00`
* a 1-byte **major** and a 1-byte **minor**
* a 1-byte **execution model**: 0 LOOP, 1 ENTRIES, 2 SCHEDULE, 6 FUNCTION, 7 NEURAL, 8 CALIBRATION. A loop is a continuous program that produces records: a click personality, or an NXS Module's personality. An entries image is a commit-driven program behind a door: a cam personality. A schedule image is a one-shot bring-up an owner runs through the host library: an NXS Hub's program, a host's description, or a compiled graph. A host's description has its ports and its rows and no program. A compiled graph is a released NXS Hub image's sealed section under the plain records of one rig
* the bytes 3, 4 and 5 of the execution model are retired: no compiler writes them, a reader refuses them, and they stay reserved. An NXS Pod stores a loop in its `CLICK` socket and an entries image in its `CAMERA` socket, and refuses a schedule image at upload. An NXS Module stores a graph image in a SCHEDULE-kind socket, up to its row `store_max`, and runs it at `ACTIVATE`. Every other loop, entries or schedule image it stores in an IMAGE socket (§6.5, §6.13)
* a function, a neural or a calibration image carries an empty program and a body after its trailer. The body is a function block's code, a neural block's model asset or a calibration table. `LOAD` refuses one with `ENOTSUP`, and `SAVE` puts one in no socket
* a 1-byte **flags** field, bit 0 the bytecode section is sealed, bit 1 reserved, bit 2 the sealed section carries its key's check value
* the personality-name length and the parameter and output counts
* a 2-byte **probe length**, the offset inside the bytecode where `probe()` ends and `configure()` begins
* a 1-byte **probe strength**, what a passed `probe()` proves: 0 presence, 1 signature, 2 id
* 2 reserved bytes, which read 0

A probe length past the end of the bytecode is refused at load. So are a probe strength past 2 and a reserved byte that is not 0. The major and minor are the image format the firmware executes, the MAJOR and MINOR of the release that built the image. The device's `RELEASE` names the release it runs (§2).

A presence probe asserts an acknowledge alone. A signature probe asserts datasheet reset values that no other shipped personality's part shares. An id probe asserts a register that names the part. The device serves a passed probe in `PROBE` as the verdict of its strength: ANSWERS, CONSISTENT or IDENTIFIED (§4.1). A failed assertion reads MISMATCH, and so does any other failure once a device acknowledged a transaction of the probe. A probe that fails before any acknowledge reads SILENT, and so does a bind whose address scan heard none, without running the probe.

SPI has no acknowledge, so every SPI transfer counts as acknowledged. A probe on SPI never reads SILENT, and an empty socket reads MISMATCH there.

A stream read that delivered bytes counts as an acknowledge, since a stream has none. The NXS Pod door's `PROBE` reads UNKNOWN from an upload of a sampling image until the next probe ends. An activation, a run and a reset hold it the same way. An attempt after a failed probe holds nothing: the cell keeps its verdict until an attempt ends another way.

After the name comes the bytecode section. When plain, it is a 2-byte length and the bytes. When sealed, it is a 16-byte nonce, the key's 4-byte check value where flag bit 2 is set, the 2-byte length, and the ciphertext. The cipher is AES-128-CTR under a key the firmware holds. The device decrypts the ciphertext into its program buffer at load and never serves it back. The probe block, the parameters, the outputs, and the communication-profile trailer (§10.2) follow.

The check value is the first 4 bytes of the key's AES-128 encryption of the 16 ASCII bytes `nxs-key-check-v1`. A device refuses a section whose check value is another key's with `EACCES`, before any instruction runs. The sealer sets bit 2 on an image of minor 4 or later. A device of an earlier minor therefore refuses such an image as one that needs a newer firmware. A sealed section of minor 4 or later without bit 2 does not parse, since it would unseal under any key.

An NXS Pod serves its own key's check value in `SEAL_CHECK` (§4.6). A host refuses to upload an image whose check value differs, and names both keys by kind, development or release. An NXS Pod that serves zeros there takes the upload.

A descriptor trailer follows: a count byte, then records of type, length and bytes. It closes every image but a function, a neural and a calibration image, whose body follows it.

The trailer takes at most 8192 bytes in a loop, an entries, a function, a neural or a calibration image. It takes at most the image's 32768 bytes in a schedule image. The type is 1 byte and the length 2 bytes, little-endian. Type 0 names no record, and the tool and the device refuse an image that carries one. The device keeps the trailer as it is and serves it in its door's description (§4.5). Record types:

* 1 MODES: the index of the `mode` parameter, then each mode's value, geometry, timing, and name
* 2 CONTROLS, 4 CAPTURE (reserved)
* 5 INSTANCE\_CAL: a personality's calibration, laid out below. It carries the calibration record's size and layout and the names of the procedures `PROC_START` runs by place (§6.9). A click image carries it when its personality serves a `MOUNT_ORIENTATION` row
* 3 LAWS: the id of the law family that writes it, a `LawFamily`, then the family's own payload. Ids 1 `generic`, 2 `sony_imx` and 3 `native` are the shipped camera families. Id 4 `processing` is the record of a block an NXS Module runs, laid out below. Ids 128 to 254 are free for a family outside the product tree, and a family that registers an id another family holds is refused. A host finds a personality's family by its `meta.chip`
* 6 IDENTITY: the 64-byte record every image carries, laid out below. It holds the address, the firmware version, the serial, the compatible and the product. An image carries no serial and firmware version `0.0.0`. A host names a block by the model its compatible names after the vendor
* 7 PROGRAM
* 8 TRIGGERS: the index of the `trigger` parameter and each conversion's value and name
* 9 SHIPPED, retired: the number stays reserved, no compiler writes it and every decoder skips it
* 10 STATUS: the status probes, register, format, decode table
* 11 RUN\_PARAMS, retired: the number stays reserved, no compiler writes it and no host reads it
* 12 CAMERA\_MAP: the camera law an NXS Pod converts the `PARAMS` rows with (§4.5), laid out in the [NXS Device Interface §6.1](../nxs-device-interface/). It carries the mode count, the gain factor and the indices of the 12 VM run values a commit stages. The gain range in capture units, the frame-length capacity and the exposure minimum and margin follow. Then come a law row per mode, its line time and frame-length floor, and the mode table (§4.5). Three u16 bounds follow, the longest a run of APPLY, RUN and GATE takes, which a door paints in `RUN_MS` plus `BOUND_LATENESS_MS` (§6.4). The part probe closes it: a code count, the part register, the wake register and each code's part, the `PART` row's value (§6.11)
* 13 `PARAMS`: the parameters a personality declares, one 64-byte row each (§4.5) with its name, unit, id, type, kind, flags, default and values. A click image always carries it, and a cam image carries it beside CAMERA\_MAP. A click personality's rows are its VM parameters, which the NXS Pod door also serves (§4.5). The camera door serves a cam personality's rows verbatim. An NXS Hub or host image carries a row for each parameter a declaration sets on its block and for each public parameter. It carries none when it declares neither
* 14 OUTPUTS: the output fields a sampling or module personality declares, one 64-byte row each (§6.6). A row holds the name, unit, semantic, type, flags, count, position, scale and offset. A field whose scale follows a parameter carries the scale at the parameter's compiled value
* 15 PORTS: the typed ports an image's block offers, one 32-byte row each, 32 at most, which a graph connects by type. A connector takes one row and each of its members one more. Every image the compiler writes carries it, and a graph image carries none. The table below lays out a row
* 16 GRAPH\_SOURCE: a graph image's source, 16 bytes, the digest of the declaration it compiles. A graph image is its GRAPH records under an empty program section. Each `vm` block's program is an image of the owner's store, the NXS Hub personality's among them
* 17 CAMERA\_HEAD: a camera personality's head, 16 bytes laid out below. It holds the register and value widths, the identity and alive registers, the default mode and the trigger flags
* 18 BODY: the body of a function, a neural or a calibration image, 8 bytes laid out below. It holds the body's length and its CRC-32. Each of the three carries exactly one. The tool and the device refuse the record on an image of any other model
* 19 DRAWING: a subsystem's drawing, compact ASCII JSON, its five keys in a fixed order and each map's entries in its source's order. `summary` holds the summary, `nodes` the inner blocks by name with each one's type and parameters, and `connections` the connections between their ports. Then `ports` holds each port the subsystem shows by its inner end, and `parameters` each parameter it shows by its inner row. It rides a schedule image with an empty program, beside the `IDENTITY` that names the subsystem's type. The tool expands the drawing into the graph. The tool refuses a loop or an entries image that carries the record, and a device keeps the record as it keeps every trailer record
* 20 ENTRIES: the entries a program of the schedule model names, one 32-byte row each with the entry's number and name. An NXS Hub personality and a serializer personality carry it, and a step's line names a `vm` block's entry by it. An NXS Pod's own trailer carries it for its `upload` and `firmware` programs
* 21 PRESENTATION: how the rows read, laid out below. One 8-byte entry per `PARAMS` row carries a display unit, a decimal exponent and a flags byte. Then come the names of the rows whose flags bit 0 is set, in row order. A host prints a row's value from this record alone. Every image that carries `PARAMS` carries it, its entries in the rows' order
* 22 MODEL: the model asset a module personality names, 64 bytes. The asset's name fills 32 bytes of ASCII, NUL-padded, and its SHA-256 the next 32 as raw bytes. `nxs compose` converges an NXS Module's model partition to the asset of that hash. `nxs personality check` and `nxs compose` refuse a personality whose model the installed assets lack, or carry with other bytes
* 23 VALUES: a block's output value ports as its status program writes them, one 32-byte row each, 32 at most, laid out below. An NXS Hub personality that offers ports carries it, and so does a serializer personality. A cam image carries it beside `PARAMS`, a row for each output value its camera door serves as a row. An NXS Pod's own trailer carries it for `alive`
* 24 ROW\_VALUES: the values of one enum row that do not fit inline (§4.5), after `PARAMS`. It holds the row's index in its trailer's `PARAMS` record as u16 and the value count as u16. The values follow as u32, in the device's order. The row sets bit 3 of `TYPE` and carries `COUNT` 0 (§4.5)
* 25 GRAPH\_CONNECTIONS: every connection the solver stages between two blocks of a graph image, one 32-byte row each, 128 at most, laid out below. A row names the producing block and port, the consuming block and port, and the kind, a value or a law
* 26 GRAPH\_PROGRAMS: each block's programs by name, one 64-byte row each, 128 at most, laid out below. A row names the block, the program and the schedule or the entry that runs it. It states the event that runs the program, and a witness event's watched value, its edge, a debounce and a run limit. It names the resources the program holds
* 27 GRAPH\_BLOCKS: the blocks of a graph image, one 128-byte row each in block order, laid out below. The table is the image's only list of blocks. A row names the block, its resource and its address. It names the runner of its programs, and its image by name and CRC-32. Each block's base staging follows the rows in block order, one 8-byte row per staged parameter
* 28 GRAPH\_RESOURCES: the ports of a graph image's blocks that programs touch, one 64-byte row each, 8 at most, laid out below. A row names the block whose port it is, the port's name, the declaration's `required` pin and the block's value that is the resource's readiness
* 29 GRAPH\_SCHEDULES: a graph image's schedules, 32 of 64 steps at most. A 4-byte head carries the count. Each schedule follows as a 64-byte head, its name and its step count, then its 8-byte steps. The executor runs a schedule by its index, and an owner finds it by its name
* 30 GRAPH\_PORTS: the CSI outputs of a graph image's blocks, one 32-byte row each, 16 at most, laid out below. A row names the block, the output's lanes, its lane rate and the output port's name. The executor reads no row
* 31 BUILT\_IN: one built-in block of the device whose own image carries it. Its payload is the block's description image, a schedule image with an empty program named by the block's type. That image carries the block's `IDENTITY`, `PORTS`, `PARAMS`, `PRESENTATION` and a `LAWS` record of family 4. The device's own image, a schedule image, carries one per built-in block
* 0xE0 to 0xEF are vendor records the tool never interprets, and an unknown type is kept and skipped

A function, a neural or a calibration image carries its body after its trailer. The body starts at the first multiple of 64 bytes past the trailer, and the pad bytes before it read 0. It runs to the image's end, and its `BODY` record states its length and its CRC-32. A function image takes 65536 bytes at most, a neural image 2097152 and a calibration image 1024, each counted whole. The CRC-32 of the whole image stays the image's name.

The tool and the device refuse such an image that is sealed or carries a program, and one whose body is empty. It refuses a calibration image whose body is not 512 bytes, and an image past its model's bytes. It refuses a pad byte that is not 0, and a body that ends short of the record's length or runs past it. It refuses a body whose CRC-32 is not the record's. Any other image's bytes after its trailer are not read.

The tool does not describe or upload a function, a neural or a calibration image. It does neither with an image that carries a `BUILT_IN` record or a `LAWS` record of family 4.

A `PARAMS` row's id names its family in its high byte, a `ParamFamily`. Families 0 to 3 are the shipped ones (§4.5). Families 128 to 254 are free for a family outside the product tree, and a family that registers an id another family holds is refused.

A row of the PORTS record:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `NAME` | 16 | ASCII, NUL-padded: the port's name, unique in the personality, such as `gmsl.A` |
| 16 | `TYPE` | 1 | `0` csi, `1` gmsl, `2` i2c, `3` cyphal-can, `4` cyphal-serial, `5` usb, `6` uart, `7` csi, `8` click, `9` value, `10` connector, `11` gpio. Type `0` carries an NXS Hub's streams, and type `7` one sensor's stream. `12` frames is reserved, with no attributes. `13` records, `14` bytes and `15` run are the stream and execution types, with no attributes. A bytes output feeds a frames input too. Types `0xE0` to `0xFE` are free for a family of another vendor, which registers its own types there. A type registered twice, or a family's type in the shipped range, is refused |
| 17 | `DIRECTION` | 1 | `0` an input, which takes one source. `1` an output, which feeds the inputs connected to it. `2` a bus whose ports are peers, and the direction of every connector |
| 18 | reserved | 14 | `0` |

A row of the VALUES record:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `NAME` | 16 | ASCII, NUL-padded: the value's name, unique in the block, such as `gmsl.A.locked` |
| 16 | `PARAM` | 1 | The program parameter the status program stores the value in. A cam image's row names the camera door's row instead, whose value is the cell at `LIVE + 4 PARAM`. A device's own trailer names a header cell of its door |
| 17 | `BIT` | 1 | The value's first bit in that parameter |
| 18 | `WIDTH` | 1 | The value's width in bits, 1 to 32 |
| 19 | reserved | 13 | `0` |

A step of a schedule of the GRAPH\_SCHEDULES record:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `BLOCK` | 1 | The block that runs the step, its row of GRAPH\_BLOCKS by its number |
| 1 | `ENTRY` | 1 | The block's program entry, as its runner reads it. A `vm` block runs an entry of its image. An NXS Pod runs its camera personality's entries `0` to `5` and its own trailer's, `6` upload and `7` firmware. A camera door takes the row it commits, the host an entry of its programs |
| 2 | `RESOURCE` | 1 | The resource the step acts for, its row of GRAPH\_RESOURCES, `0xFF` for none |
| 3 | `FLAGS` | 1 | Bit 0: the step stages an override. Bit 1: a failure is reported and the schedule goes on. Bit 2: the step runs at the address its value names. Bit 3 is reserved and 0. Bits 4 to 7: the override's parameter, or a door commit's kind |
| 4 | `VALUE` | 4 | u32 LE: the override's value, a door commit's row value or a host program's argument. A firmware step's build CRC, or the address a bit-2 step runs at |

A row of the GRAPH\_BLOCKS record:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `BLOCK` | 1 | The block's number, its slice of the port Context. The rows come in rising number. The tool numbers the host `0` and the NXS Hub `1`, then each link's serializer, NXS Pod and camera from `2`, three numbers a link |
| 1 | `RESOURCE` | 1 | The resource the block belongs to, its row of GRAPH\_RESOURCES, `0xFF` for none. The steps and the status read of a block whose resource is down wait for it |
| 2 | `ADDR` | 1 | The bus address the block answers at, `0` for the owner |
| 3 | `STAGE_COUNT` | 1 | The staging rows of this block that follow the table |
| 4 | `ENTRY_PARAM` | 1 | The parameter of a `vm` block's image a step's entry is staged into, `0xFF` for another runner |
| 5 | `RETRIES` | 1 | The register retry ladder a `vm` block's runs take: the further attempts after a failed register transaction. `0` here and in `RETRY_DELAY_MS` runs the host VM's own ladder, 8 further attempts 150 ms apart |
| 6 | `RETRY_DELAY_MS` | 2 | u16 LE: the pause between the ladder's attempts, in milliseconds |
| 8 | `NAME` | 32 | ASCII, NUL-padded, 31 characters at most: the block's name, its declaration's node name, by which a step's line names it |
| 40 | `RUNNER` | 32 | ASCII, NUL-padded, 31 characters at most: what runs the block's programs. `vm` runs its image at the block's address, `owner` calls the owner back, and any other name is a package the executor registered under it. The tool's executor registers `pod` for an NXS Pod door and `door` for a camera door. A device that runs more than one root picks a root's port by its rows' runners, never by the root's name or its socket |
| 72 | `IMAGE` | 32 | ASCII, NUL-padded, 31 characters at most: the program a `vm` block runs, or the personality an NXS Pod door's store holds. Empty for a block without one. Every `processing` row of one root names the root's one order image, and `nxs compose` refuses a second name or CRC-32 among them |
| 104 | `IMAGE_CRC` | 4 | u32 LE: the CRC-32 of that image's bytes, the NXS Hub's program's as every other block's. An NXS Pod's `STORE_CRC` serves the same number for the socket that holds it |
| 108 | reserved | 20 | `0` |

A staging row is 8 bytes: the parameter's index in the block's parameter list, 3 reserved bytes and its u32 LE value. Every run of the block's program stages its rows first.

A row of the GRAPH\_RESOURCES record:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `RESOURCE` | 1 | The resource's row in the table |
| 1 | `BLOCK` | 1 | The block whose port it is, its row of GRAPH\_BLOCKS |
| 2 | `REQUIRED` | 1 | `1` where the declaration pins it required: a bring-up that leaves it down refuses. `0` runs the port degraded without it |
| 3 | `READY` | 1 | The VALUES row of the block whose value is the resource's readiness, `0xFF` for none. The executor writes the value 0 when it takes the resource down |
| 4 | reserved | 4 | `0` |
| 8 | `NAME` | 32 | ASCII, NUL-padded, 31 characters at most: the port's name in its block, such as `gmsl.A` |
| 40 | reserved | 24 | `0` |

The head of a schedule of the GRAPH\_SCHEDULES record, which its steps follow:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `NAME` | 32 | ASCII, NUL-padded, 31 characters at most: the schedule's name, such as `up`, `status` or `join` |
| 32 | `STEP_COUNT` | 1 | The steps that follow, 64 at most |
| 33 | reserved | 31 | `0` |

A row of the GRAPH\_PROGRAMS record:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `BLOCK` | 1 | The block that declares the program, numbered as GRAPH\_BLOCKS numbers it |
| 1 | `NAME` | 32 | ASCII, NUL-padded, 31 characters at most: the program's role, such as `up`, `status`, `recover`, `upload` or `trigger` |
| 33 | `SCHEDULE` | 1 | The schedule whose steps run the program, `0xFF` for a program of one entry or of its arguments alone |
| 34 | `EVENT` | 1 | The event that runs it: `0` forced, on an ask. `1` initialization, at the bring-up in table order. `2` periodic, every tick of the executor. `3` at the park. `4` witness, on the watched value's edge. `5` counts, after the block's periodic program into the same slice, at each tick and at the cadence a held look's owner names |
| 35 | `WATCH_BLOCK` | 1 | The block whose value the event watches, `0xFF` for none |
| 36 | `WATCH_VALUE` | 1 | The watched value's index in that block's slice, a camera's `state` 0 and its rows from 1, `0xFF` for none. A resource's readiness is such a value |
| 37 | `EDGE` | 1 | The edge that runs an `EVENT` `4` program: `0` a fall to 0, `1` a rise from 0, `2` any change |
| 38 | `DEBOUNCE_MS` | 2 | u16 LE: how long the value holds past its edge before a run and between runs. A second edge inside it escalates |
| 40 | `LIMIT` | 1 | The runs the policy allows per edge, `0` for no limit. The value going back allows them again |
| 41 | `TOUCHES` | 1 | What the program holds: bit 0 its resource, bit 1 every resource of the port, bit 2 the bus for its whole run |
| 42 | `ENTRY` | 1 | The block's program entry a program without a schedule runs, as a step's `ENTRY` names it. `0xFF` for a schedule's program, and for a program of its arguments alone, a camera door's `set` |
| 43 | `RESOURCE` | 1 | The resource the program acts for, its row of GRAPH\_RESOURCES, `0xFF` for none. Its schedule runs that resource's steps |
| 44 | `ESCALATE` | 1 | The row of the program a second edge inside the debounce makes due, `0xFF` for none |
| 45 | `FAILS` | 1 | The failed runs in a row after which the executor parks the program's resource, `0` for none. Its policy entry counts them |
| 46 | reserved | 18 | `0` |

A step's line names its block and its entry, `up 5: nxs-hub-cam0 remap`. The entry is named by its one-entry program, else by the entry name of the block's image. A program can carry more than one row, an event each, and an `EVENT` `4` row with no debounce carries a limit. The programs a Context follows, each `EVENT` `4` row that watches a value and each escalation, are 8 at most. An NXS Pod declares its eight programs, a camera that takes a trigger `trigger`, and the host one program per entry a schedule runs.

A step that ran a head's probe adds a line of its verdict's `PROBE` code, named by the link's camera block. `B.camera: probe 2` reads MISMATCH. The host's run of a bare head judges the probe step by step, as an NXS Pod judges its configure's. An NXS Pod's configure that ended reads the verdict from the camera door's `PROBE`. The owner reads one verdict per link from the run's lines, whatever ran the probe.

A resource's readiness is a value of its block: the NXS Hub's `gmsl.A.locked` for its port `gmsl.A`. The NXS Hub's `recover` carries two rows per link, both on that value's fall, both touching the link alone. One runs at each fall. The other runs after 60000 ms down. It escalates a second fall inside that debounce to the NXS Hub's `reset` while no other link is up. Its `join` carries one row per link, on the value's rise past 5000 ms, one run (§6.15).

A row of the GRAPH\_CONNECTIONS record:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `PRODUCER` | 1 | The block that produces, its number in GRAPH\_BLOCKS |
| 1 | `PRODUCER_PORT` | 14 | ASCII, NUL-padded: the producer's port, such as `gmsl.A.locked` |
| 15 | `CONSUMER` | 1 | The block that consumes, numbered as `PRODUCER` |
| 16 | `CONSUMER_PORT` | 14 | ASCII, NUL-padded: the consumer's port, such as `gain_in` |
| 30 | `KIND` | 1 | `1` a value, `2` a law |
| 31 | reserved | 1 | `0` |

The block numbers are a port Context's slices (§6.15).

A row of the GRAPH\_PORTS record:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `BLOCK` | 1 | The block whose output it is, its number in GRAPH\_BLOCKS |
| 1 | `LANES` | 1 | The output's data lanes, 1, 2 or 4. `0` where compose knows none |
| 2 | `RATE_MBPS` | 2 | u16 LE: the rate of one lane in Mbps. `0` where compose knows none |
| 4 | reserved | 12 | `0` |
| 16 | `NAME` | 16 | ASCII, NUL-padded: the output port's name in its block, such as `csi.csi` |

`nxs compose` writes one row for each output port of type `0`, csi, of every block of the image. It writes the row whether a connection takes the output or not. The rows come in block order, then each block's port order. Lanes and lane rate are the ones the solve settled on the output's connection. An output with no connection takes its block's rows, such as `csi_lanes` and `csi_rate` for `csi.csi`. An image whose blocks drive no csi output carries no record.

A reader refuses a record of a part row or past 16 rows. It refuses a row of a block the image lacks and a block's output stated twice. It refuses a name that fills its field, carries a byte past ASCII or carries a byte after its NUL. The tool's reader and the device's refuse alike.

`nxs personality records` prints one line per row, `nxs-hub-cam0 csi.csi 2 lanes at 2400 Mbps`. `nxs describe` prints each row of a root's image under its node, `cam0: nxs-hub-cam0 csi.csi 2 lanes at 2400 Mbps`, and `--json` carries them as `csi_outputs`. The image is the one a set through `nxsd` handed the root, else the root's image in the current generation, at the declared values. A camera mode the root runs at leaves its CSI outputs unchanged. Both print a `0` as `lanes unknown` or `rate unknown`, and `--json` keeps the `0`.

A value connection also feeds a host's connector inputs. `line_time` and `period` come from the camera whose stream the receiver times. The virtual channel takes no connection, since the NXS Hub's output row states it. A follower connection is a value connection from the leader camera's `gain` to the other camera's `gain_in`. Two value ports connect where their rows state the same unit, and a port that states no unit connects to one that states none. A law connection names a camera's laws an NXS Hub's code read while the image composed, `laws` at both ends.

A step of a link's serializer block runs one entry of its program through the NXS Hub's control channel, at the block's address. A step with bit 2 set runs at the address its value names. The `address` entry runs so at the serializer's strap address, where a source that has not moved answers. Each run stages the block's base staging: the address the graph gives it, the link's translations, the lanes and the data type. Each value lands in the parameter the program names for it. The step names its link's resource, so the schedules skip it while the link is down.

The NXS Hub names twelve values. Eight are bits of its `result` parameter. `gmsl.A.locked` and `gmsl.B.locked` are bits 0 and 1, and `gmsl.A.video` and `gmsl.B.video`, each link's pipe's video lock, bits 2 and 3. `gmsl.A.fed` and `gmsl.B.fed` are bits 4 and 5, and `alive`, the NXS Hub answering its own address, bit 6. A link's `fed` bit reads set while its pipe takes the other link's stream and that link locks. `csi.pll`, port A's transmit PLL lock, is bit 7.

`csi.overflow` is bits 0 to 15 of the `counts` parameter. It counts the reads of the `counts` entry that found a pipe's line memory overflowed, and each read clears the NXS Hub's latch. `fsync.rate` is the `fsync_rate` parameter, 32 bits wide: the frame-sync generator's rate in hundredths of a hertz, 0 while it is off.

`A.recoveries` and `B.recoveries` are bits 16 to 23 and 24 to 31 of `counts`. Each counts the runs of its link's `recover` program, one per run of the NXS Hub's `lost` entry. Each count stops at 255, the top of its width, and never wraps. A bring-up's verdict starts the slice over.

`A.errors` and `B.errors` are bits 8 to 15 and 16 to 23 of `result`, above its status bits. Each counts the reads of the `counts` entry that found the link's raw decode error counter set, and the read clears the counter. The link's forward error correction fixes these, and the NXS Hub's table shows the bit errors it fixed and the blocks it could not fix. The setup entry writes what the NXS Hub's error pin reports. The pin reports a coax line fault, a control channel past its retransmit limit, a lost video line or a frame-sync error. It never reports a decode error the link's error correction hides.

The NXS Hub's `counts` program runs the `counts` entry after its `status` program. The `status` entry reads what a look decides on and keeps each count as the slice holds it.

A serializer image names `errors`, 16 bits wide, and one 1-bit value per register its latched error rows live in, `err.<register>`. Its `status` entry reads each such register once, which clears it, and the graph runs it as the serializer's `counts` program. It counts one for each register whose latched bits read set, and sets that register's bit for this read alone. `nxsd` runs every counts program in each pass, twice a second.

`nxsd` adds each read's counts to a total per link, which `describe` prints. While `nxsd` runs, only `nxs up <port>` starts the total over. `nxsd` keeps it in memory. After a restart of `nxsd` the total starts from what the port counted since its last verdict (§6.15). `--json` carries `errors_since` beside `errors`, the time the total started, so a program sees that it started over. After such a restart the total can hold errors from before `errors_since`.

A port's type says what it carries. A port of type value carries a 32-bit number in the unit of the block's row of that name. The block's status program writes it into the block's Context slice, and a connected block reads it. Every other type is a physical connection with no data direction of its own. What a block runs once on an ask is a program of GRAPH\_PROGRAMS, no port.

A port connects to a port of its type. Types `0` and `7` both read csi, and a sensor's stream also feeds a multiplexed csi input. A gmsl input takes a gmsl output alone, a serializer's or a GMSL camera's. A gpio output drives a gpio input, a reset or a trigger line.

A port carries no attribute of its own. Its type names its attributes in the contract's `PortAttributes` table. A CSI port has lanes, a rate, virtual channels, a data type and its clock lane's mode (`ClockMode`). It also has the channel an output parks embedded-data lines on and the pixel clock it states to its receiver.

A GMSL port has a rate, and a sensor's csi port lanes, a rate, a data type and a clock mode.

An attribute is a row of the block named for the port, lower case with `_` for a dot: `gmsl_a_rate` holds the rate of `gmsl.A`. A connector's member takes its connector's name, so `csi_lanes` holds the lanes of `csi.csi`. A row may drop the attribute's words after its first: `csi_rate` holds `rate_mbps`, `csi_clock` the `clock_mode`, `csi_embedded` the `embedded_vc` and `csi_pclk` the `pclk_khz`. A rate row names no unit and states it as the row's unit. A row of the port's name that its type names no attribute for is no attribute.

An attribute a block's facts fix is a row with one value. A block's package states such a row beside the rows of its image, and the block's description carries both. The NXS Hub's directory states each CSI output's clock mode, embedded-data channel and pixel clock this way. A cam image's description states its `csi_clock` from its facts' `capture.clock_noncontinuous`.

A connection solves each attribute both of its ports state. A pinned value stands where the other end takes it, and an unpinned one takes the largest value both take. The NXS Hub's `csi_rate` and the host's `<connector>_rate` therefore solve to the lower ceiling. Where the two ends do not both state the clock mode, the clock runs continuously. Where they do not both state the embedded-data channel, each stream's lines ride the stream's own channel. Where they do not both state a pixel clock, each stream keeps its camera's.

A port type names its limit attributes: the lanes and the lane rate of a `csi` port, the rate of a `gmsl` port. A source that states one feeds no input whose block states no parameter for it. `nxs compose` refuses the connection and names `nxs describe <type>`.

A device names a port by the physical connection it carries. A cable or a board connector is a port of type connector, whose members are the lines it carries. A member is a port named `<connector>.<member>` with its own type and direction. A line between two connectors pairs each output member, or bus member, with the input member of the other connector that it feeds. A member with no counterpart stays unconnected. A line may also join one member alone, as `nxs-hub-cam0.csi.csi: [host.cam0.csi]` does, and a connector does not join a plain port.

A click image offers one port, its output `mikrobus` of type click. A cam image offers its connector `csi` and the camera's value ports beside it (the table below). The connector's members are `csi.csi`, a csi output, `csi.i2c`, an i2c input, and the gpio inputs `csi.reset` and `csi.trigger`. Its `trigger` program is a program of the camera's block.

The NXS Hub image offers the gmsl inputs `gmsl.A` and `gmsl.B` and two connectors. `csi` carries `csi.csi`, a csi output, `csi.i2c`, an i2c input, and `csi.reset`, a gpio input. `mezz` carries `mezz.csi`, a csi output, `mezz.i2c`, an i2c input, and `mezz.reset` and `mezz.trigger`, gpio inputs. Beside them stands `trigger`, a gpio input. `trigger` and `mezz.trigger` reach the deserializer's one trigger pin.

A cam image's ports beside its connector:

| Port | Type | Direction | What it carries |
|---|---|---|---|
| `line_time` | value | output | The line the camera runs, in ns, its door's `line_time` row |
| `frame_period` | value | output | The frame period the camera runs, in ns |
| `mode` | value | output | The mode the camera runs, its door's `mode` row |
| `gain` | value | output | The analog gain in mdB, its door's `gain` row |
| `exposure` | value | output | The exposure in µs, its door's `exposure` row |
| `state` | value | output | Its camera door's `STATE` |
| `gain_in` | value | input | The gain a follower connection copies from another camera's `gain` |
| `exposure_in` | records | input | The exposure and the gain one driver sets on one frame: `exposure_us` then `gain_mdb`, u32 LE each, which the camera commits as one |

One source feeds `exposure_in`, and one output may feed several cameras. A camera whose `exposure_in` is fed takes no `gain_in`. A camera that its NXS Hub paces by a pulse whose low time is its exposure takes no `exposure_in`. The connection is no value connection, so the image writes no connection row for it.

The camera's `trigger` program commits its `trigger` row, fast or free. On a camera door it is the door's commit of the row, and on an NXS Pod or a bare head the personality's trigger entry.

A camera door's `set` program has no entry of its own. It commits the rows a caller stages, each under the row's own kind. A session's exposure loop runs it on no host: the loop writes the camera's V4L2 controls, and the kernel driver commits them at the door.

The cam image's VALUES record names each output value port its camera door serves as a row, 32 bits wide at the row's live cell. The `frame_period` comes from the NXS Pod block's staging, and `state` from the door's `STATE` cell, so the record names neither.

A serializer image offers its connector `csi` and `gmsl`, a gmsl output. The connector's members are `csi.csi`, a csi input, `csi.i2c`, an i2c output toward the NXS Pod or the head, and `csi.trigger`, a gpio output. Its rows are `address`, the address the graph gives it, `gmsl_rate`, `csi_lanes` and `csi_data_type`.

A host image's type is its host's word: `jetson`, `modalix` or `linux`. It offers each camera connector as a port of type connector, `cam0`, and with a frame library the frames input `frames`, its encodings in `frames_encoding`. Its members are `cam0.csi`, a csi input, `cam0.i2c`, the I²C bus the host masters, and `cam0.reset`, a gpio output. Its rows `cam0_lanes` and `cam0_driver` hold the connector's lanes and who drives the NXS Hub behind it. Its other attribute rows state what the connector's receiver takes: on the Jetson `cam0_rate`, `cam0_vcs`, `cam0_clock`, `cam0_embedded`, `cam0_pclk` and `cam0_frame_gap`. The host's programs read the attributes the connection into the connector settled, and no fact of the block that feeds it.

The Jetson's `cam0_frame_gap` is the longest gap after a frame's readout that its capture stack takes whole, 44600 µs, its one value. Past it the stack loses the first 1.05 ms of every frame, so `compose`, `nxs up` and `nxs <node> set` refuse a rate that leaves a longer gap.

The Jetson's block adds `cam0_table_formats` beside its image's rows, the pixel formats a port's boot table carries, 1. Its capture stack takes every mode of a node in the bit depth and the Bayer phase of the node's first row. So `compose`, `nxs up` and `nxs <camera> set mode=` refuse a mode of another depth or phase than the table's. A host that states no such row keeps every mode row of the port's pool in its table.

The `linux` host's block adds `cam0_phases` beside its image's rows, the Bayer phase its frame session serves a colour link in, `rggb` alone. `compose`, its dry run, `nxs up` and `nxs <camera> set mode=` refuse a colour link of another phase than the `cam0_phases` row's, naming the link's phase and the row's. A monochrome link takes no phase.

The `modalix` host image adds `cam0_formats`, the formats its receiver takes at once: 1, one data type and size on every link. It also adds `cam0_isp_sizes`, the sizes its ISP opens a colour link's context at: 1920x1080, 2048x1080 and 2432x2048. Its `cam0_data_type` lists the CSI-2 data types its frame library takes, 43 alone, RAW10. It is the `data_type` attribute of `cam0.csi`.

The `modalix` host image adds three value inputs per connector for each virtual channel its receiver captures, `cam0.vc0`, `cam0.door0` and `cam0.part0` for the first. The solver stages them for each stream of the NXS Hub's output in the NXS Hub's link order, link A's at place 0. They hold the stream's virtual channel, the address of its camera's door and the part on that camera's head. A place no stream rides holds `0xFF` in `vc`.

The physical connection's solved lanes and rate land in `cam0_lanes` and `cam0_rate`. The port overlay and the capture pipeline take the doors and the channels from these values alone. The port overlay also takes the connection's solved clock mode.

A trigger source is a block of node type `trigger-source`. It offers one gpio output, `out`, the pulse line. Its rows are `rate_mfps`, the pulse rate in thousandths of a pulse a second, and `width_us`, the pulse width in microseconds. Each row's id is `CUSTOM`, so a host offers it by its name (§4.5).

A declaration may name a trigger source, and `compose` stages its rows with no program for it. No schedule step drives its line. A port image that names no trigger source is byte for byte the image it is without one.

On a rig an NXS Module owns, a trigger source drawn into the NXS Hub's `mezz.trigger` is a block the NXS Module runs. Its line takes that input from the NXS Module's cable. Its block stages `rate_mfps`, then `width_us`, each a u32. The image's connections carry the line as `out -> <nxs-hub>.mezz.trigger`, a law connection.

Under the NXS Hub's `sync_source: external` its heads take the pulse that arrives on its trigger pin. One block feeds `trigger` or `mezz.trigger`, and its `rate_mfps` is the pulse's rate. Its `width_us` is the exposure, held under the pulse period less the heads' trigger frame readout. The rate laws judge the rate at the driver's `rate_mfps`, and a refusal names the nearest rates. `sync_fps` and `exposure` are not applicable.

`compose` refuses three wirings of the pin. Under `external` with nothing on either input, it offers `free` and `fsync`. With both inputs fed, it refuses the line into `trigger`. Under `free` or `fsync`, it refuses a line drawn by itself into either input. A cable's member is no such line, so a module on the mezzanine composes under any value.

A graph image offers none. A device that serves the map states its own ports in the `PORTS` record of its own trailer, the last of its description. An NXS Pod's ports:

| Port | Type | Direction |
|---|---|---|
| `ser` | connector | bus: `ser.csi` csi output, `ser.i2c` i2c input, `ser.trigger` gpio input |
| `head` | connector | bus: `head.csi` csi input, `head.i2c` i2c output, `head.reset` and `head.trigger` gpio outputs |
| `mikrobus` | click | bus |
| `can` | cyphal-can | bus |
| `serial` | cyphal-serial | input |
| `alive` | value | output |

An NXS Camera's description is its cam personality's, whose connector `csi` carries `csi.csi`, a csi output, and `csi.i2c`, an i2c input. An NXS Module offers the connector `mezz`: `mezz.csi` csi input, `mezz.i2c` i2c bus, `mezz.reset` and `mezz.trigger` gpio outputs. Its connector `csi` takes a head's adapter: `csi.csi` csi input, `csi.i2c` i2c output, `csi.reset` and `csi.trigger` gpio outputs. It offers `serial` cyphal-serial input, `can` cyphal-can bus, `usb` usb output and `i2c` i2c input. A tool that reads a device whose own trailer carries no `PORTS` record takes these from the class its `MODULE_KIND` names (§4.1).

A store socket's image binds the connector whose ports match its `PORTS` record, member for member with the opposite direction. On an NXS Pod the `CAMERA` socket's image binds the `head` and the `CLICK` socket's the `mikrobus` socket. An image that binds no connector, or the connector of the other socket, is refused `ENOTSUP` (§5).

An NXS Pod's `upload` program stores a personality in its store, and `firmware` replaces its build. Each takes an image from the owner's store, named by its CRC-32. Its own trailer's `VALUES` record names `alive` and `probe`, the door's `STATE` and `PROBE` cells, 8 bits wide each.

The head of the IDENTITY record, 64 bytes:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `ADDRESS` | 1 | The block's 7-bit bus address, `0` where it has none |
| 1 | reserved | 1 | `0` |
| 2 | `FW_MAJOR` | 1 | The firmware version the block runs or was built against, `0` where it has none |
| 3 | `FW_MINOR` | 1 | |
| 4 | `FW_PATCH` | 1 | |
| 5 | `SERIAL_LEN` | 1 | Bytes of `SERIAL` in use, `0` for a block without one |
| 6 | reserved | 2 | `0` |
| 8 | `SERIAL` | 16 | The block's serial, raw bytes MSB first |
| 24 | `COMPATIBLE` | 32 | ASCII, NUL-padded: the block's compatible, the type a declaration names it by, such as `acme,des1` |
| 56 | `PRODUCT` | 8 | ASCII, NUL-padded: the product name the tool prints, such as `NXS Hub` |

The CAMERA\_HEAD record, 16 bytes:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `REG_BITS` | 1 | The register address width in bits |
| 1 | `VAL_BITS` | 1 | The register value width in bits |
| 2 | `DEVICE_ID_REG` | 2 | u16: the identity register, `0xFFFF` for a head without one |
| 4 | `DEVICE_ID_WIDTH` | 1 | Bytes of the identity value |
| 5 | `DEVICE_ID` | 2 | u16: the identity value |
| 7 | `ALIVE_REG` | 2 | u16: the register a liveness read takes, `0xFFFF` for a head without one |
| 9 | `DEFAULT_MODE` | 1 | The `MODE_VALUE` the head runs when the declaration names none |
| 10 | `FLAGS` | 1 | Bit 0: the head takes the NXS Hub's trigger. Bit 1: the trigger pulse's width is the exposure |
| 11 | reserved | 5 | `0` |

The INSTANCE\_CAL record, a 4-byte head, then each procedure's name:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `RECORD_SIZE` | 2 | u16: bytes of the calibration record the `CALIBRATION` region holds (§4.6) |
| 2 | `LAYOUT` | 1 | The record's layout: `1` the IMU's four 64-byte blocks |
| 3 | `COUNT` | 1 | How many procedures follow |
| 4 | `NAMES` | | Each procedure's name by its place: a length byte, then its ASCII. The IMU layout names `gyro` then `mag` |

An entry of the PRESENTATION record, one per `PARAMS` row in row order:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `UNIT` | 6 | ASCII, NUL-padded: the unit a value is shown in, `dB` for a row served in `mdB` |
| 6 | `EXPONENT` | 1 | Signed: a shown value is the served value times ten to this power, `-3` for a row served in thousandths |
| 7 | `FLAGS` | 1 | Bit 0: the record's tail names this row's values |

The names follow the entries, for each row whose bit 0 is set, in row order. A row's names are a count byte, then per value a length byte and the name, 1 to 31 printable ASCII characters. They name an enum's values in the order of its values, and a range's from its min by its step. No two names of a row are alike. A gain row served as `0` to `48000` by `100` in `mdB` reads `0..48 by 0.1 dB` through an entry of unit `dB` and exponent `-3`. A stream row reads `off` and `on` through its names.

The BODY record, 8 bytes:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `LENGTH` | 4 | u32: the body's bytes, from the first multiple of 64 past the trailer to the image's end |
| 4 | `CRC` | 4 | u32: the CRC-32 (IEEE) of the body's bytes alone |

The body of a calibration image, 512 bytes in four blocks of 128. Every byte no field holds reads 0:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `WIDTH` | 4 | u32: the rectified picture's width in pixels |
| 4 | `HEIGHT` | 4 | u32: the rectified picture's height in lines |
| 8 | `BASELINE_MM` | 4 | f32: the baseline between the two eyes in mm |
| 12 | reserved | 116 | `0` |
| 128 | `EYE_A` | 128 | The first eye's table, 96 bytes, then `0` |
| 256 | `EYE_B` | 128 | The second eye's table, in the first eye's layout |
| 384 | reserved | 128 | `0` |

The head of a `LAWS` record of family 4, 16 bytes. Compact ASCII JSON of the block's laws follows it to the record's end, and no device reads the JSON:

| Offset | Field | Bytes | Meaning |
|---|---|---|---|
| 0 | `FAMILY` | 1 | `4` |
| 1 | `TYPE_ID` | 1 | A built-in block's type id in its device's order, `0` in the image of a block that does not come with its device |
| 2 | reserved | 6 | `0` |
| 8 | `GLUE_INTERFACE` | 4 | u32: the glue interface a function image's body is built against, `0` in any other image |
| 12 | `STACK_BYTES` | 4 | u32: the stack a function image's body runs on, a multiple of 8, `0` in any other image |

The layouts of the graph records are the `GraphSourceField`, `BlockField`, `GraphStageField`, `ResourceField`, `GraphSchedulesField`, `ScheduleField`, `GraphStepField`, `ProgramField`, `ConnectionField`, `GraphPortField`, `EntryField` and `ValueField` tables of `constants/nxs_map.yaml`. The tool composes a graph image beside the released NXS Hub image and seals nothing. The NXS Hub's sealed image goes to the owner's store as it is, and the records are plain.

The tool reads a root's stored graph image before `nxs describe`, `nxs describe --graph`, `up`, `down`, `set` or `run` uses it. It holds the image to the rules the executor's parse holds. It refuses an image that does not load, is no SCHEDULE image or is past 32768 bytes. It refuses an image of a format this release does not read. It refuses a graph image with a parameter, an output, a bus profile, a probe value or address, or a seal, which a device takes. The refusal is one line that names the root, and the command exits 1.

It refuses an image that carries a graph record twice or lacks GRAPH\_SOURCE, GRAPH\_BLOCKS, GRAPH\_SCHEDULES or GRAPH\_PROGRAMS. It refuses a table past its most rows, a name that fills its field and a block with no runner. It refuses a row that names a block, a resource, a schedule or a program the image lacks, and a connection of no known kind. A name ends at its first NUL, as the executor reads it. The tool also refuses a name byte past ASCII, which a device takes. That holds for a block, a resource, a schedule, a program, a connection and the image itself.

A step on the host's block runs one of its three scheduled programs, which the host's package runs as the operating system allows. `setup` opens the `up` schedule: the host's files, the rules that name its buses and the boot table. `up` and `status` close it in that order: the capture stack set for the port, then its frames counted. The `setup` program writes only the overlays and the boot entry that differ. It ends the schedule while the running boot lacks what the boot table holds, and the owner asks for one reboot. The `linux` host runs no scheduled program, so its schedules carry none.

The boot table holds the declaration's whole port, whichever links an `up` brings up. So `nxs up cam0/A` on a host booted with the port's table installs nothing. An `up` of some of the port's links refuses what the whole port refuses, on the same line and next command as `nxs compose`.

An NXS Pod's `firmware` step names the CRC-32 of the `git describe` text its pinned build serves in `BUILD_INFO` (§6.10). The step runs before the NXS Pod's convergence, and an NXS Pod that serves that build is left alone. Otherwise the owner parks the NXS Pod's streams, pushes the build from its store through the firmware update (§7.3) and reads the build again. An NXS Pod that then serves another build stops the schedule. The NXS Pod confirms the build after its own window, and the schedule confirms nothing.

An NXS Pod that serves a `KEYHASH` other than the build's own is refused before the push. The line names both keys by kind, `the NXS Pod's bootloader takes the development key, and firmware 0x<crc> is signed with the release key`.

The [Cam Personality Reference](../nxs-cam-personalities/) lists what each record carries.

LOAD runs an image only when all three hold:

* **major == the firmware's NXS major.** A differing major means the byte layout or an opcode's semantics changed, and the image is rejected.
* **a major-1 image's minor ≥ 3.** Formats 1.0 to 1.2 carry an earlier header, and the firmware refuses them as images of another major.
* **the image's minor ≤ the firmware's NXS minor.** The compiler stamps the format version of the wheel that built the image. A firmware older than that wheel refuses the image here. It never meets an opcode, an execution model or a trailer record past the gate.

`LOAD` refuses an image that fails any of them with `ENOTSUP`. `SAVE` holds the staged image to the same gate, so an image of another format version never reaches a socket (§6.5). The host reads both as `the NXS Pod does not take this image: it needs a newer firmware (nxs <nxs-pod> run firmware <file>)`.

The contract is one-directional. Firmware of release 1.4 runs images of formats 1.3 and 1.4, and no earlier format is part of the contract. Old firmware cleanly refuses an image that needs an opcode it lacks rather than mis-executing it. A new opcode, execution model or record type ships in a new minor, and an incompatible format change in a new major. An execution model no NXS Pod stores retires in a new minor, and its byte stays reserved.

The image format version is the product version's major and minor. A 1.4.x wheel builds images of format **1.4**, and 1.4.x firmware runs them. The `nxs` tool reads an image of its own major from format 1.3 to its own format. It refuses any other format with its rebuild command. The tool recompiles every built-in personality on upload, and `nxs compose` re-provisions the stored sockets.

### 10.2 Communication profiles

A register personality declares one communication profile per bus it supports. The profile is the bus framing (address byte count, R/W bit polarity, dummy bytes, auto-increment scheme), clock ceiling, and SPI mode. The compiler bakes every declared profile into the image as a trailer. At load the firmware applies the profile matching the active `bus` parameter (§6.4) to the peripheral before `probe()` runs. A part whose SPI protocol deviates from the conventional bus is therefore reached without any per-part firmware code. Such a deviation is a 2-byte address phase, or the R/W bit cleared rather than set for a read.

Every supported bus's profile is present in the image. Switching a dual-bus part between I²C and SPI is therefore a `bus` write plus a reload, not a new image. A personality that declares no deviating profile runs the conventional register bus. That bus is a single address byte, the R/W bit in bit 7 set for a read, and implicit auto-increment.

An I²C profile also declares the register-address width, 1 or 2 bytes, the value width, 1, 2, or 4 bytes, and the byte order. The conventional profile is one address byte and one value byte. A personality whose profile declares 2-byte addresses may use the full 16-bit register operand. Every register opcode, `POLL_REG` included, moves values at the declared width.

## 11. Host Packages

A host package states one host type to the tool. It names the machine it claims, its camera connectors and their limits, its boot files, its system files and its programs. It is a directory with one `host.yaml`, and the node wheel `aliensense-nxs-<host>` carries it. A host package is no public contract ([Device Reference §5](../nxs-device-reference/#5-versioning)). It belongs to the release its `nxs` key names.

### 11.1 `host.yaml`

| Key | Holds | Required |
|---|---|---|
| `host` | the node type a declaration names | yes |
| `nxs` | the `MAJOR.MINOR` release the file is written to | yes |
| `product` | the product name `nxs describe <host>` prints after the type, as in `jetson: Jetson` | no |
| `fallback` | `true`: the package claims a machine no other package claims. Absent is `false` | no |
| `claim` | `compatible`, entries of `/proc/device-tree/compatible`, and `file`, one path that stands. Every entry must hold, and no entry reads a file's content | no |
| `release` | `file` and `pattern`, the OS release read by the pattern's group, and `stack`, the word printed before the release. `pattern` is a Python regular expression searched with `re.MULTILINE`. Its groups, joined by dots, are the release | no |
| `serial` | `file`, the file that holds the machine's serial number | no |
| `model` | `file`, the file that holds the machine's model name, and `default`, the name where it does not read | no |
| `connectors` | each camera connector by its name: `bus`, the device path of its camera I²C bus, as `/dev/i2c-cam0`, `rows` (§11.2), and `boot`, its boot facts | one of `connectors` and `discover` |
| `discover` | `pattern`, the paths whose matches are the connectors, and `rows`, the rows of each | one of `connectors` and `discover` |
| `buses` | the patterns of the bus ports the host offers | no |
| `rows` | the host's own rows, each a number | no |
| `boot` | the boot files (§11.3) | no |
| `system_package` | `repository` as `owner/repository`, `file` and `releases`: the host's kernel package on its release page, with `python` and `ros2` of each release. A release's optional `name` is the vendor's name of that system, which `nxs install` prints on a machine that runs another. `file` is the file's name, with `${release}` for the machine's release and `${arch}` for dpkg's architecture | no |
| `system` | `files`, `modes` and `commands`: the system files `nxs install` writes (§11.3) | no |
| `frames` | the frame source (§11.5) | no |
| `nodes` | `trigger` with `type`, the node type of the trigger source the package ships beside its own | no |
| `programs` | the roles of §11.4 the package's programs run in | yes |
| `encoders` | each GStreamer encoder by its element, in the order compose tries them: `codec`, `chain`, `takes`, `hardware`, `width_multiple`. Compose tries the software rows after them | no |

Every `encoders` row names `codec`, `chain`, `takes` and `hardware`. `codec` is `h264` or `jpeg`. `chain` is the element chain after the session's device buffer. A chain may name the holes `{width}`, `{height}`, `{fps}`, `{bitrate_kbps}`, `{bitrate_bps}` and `{jpeg_quality}`, and the tool refuses any other. `takes` is a list of the session encodings the element takes, as `[nv12]`. `width_multiple` is a positive number.

Every host takes two software rows after its own, `x264enc` for `h264` and `jpegenc` for `jpeg`. Each converts to I420 with `videoconvert` on every core and takes `nv12`, `rgb8` and `mono8`. A host that states a row of either element keeps its own row in its own place. A host with no `encoders` key takes the two software rows alone.

A package states one `claim` and one connector table, and a connector takes no key that names a carrier. A carrier whose connectors differ is a package of its own. It states its own `host`, `claim` and `connectors`, and each package claims its own carrier alone.

A package ships a DDS profile as a file in its directory, as the Modalix package's `fastdds.xml`, and its node wheel carries it. No key of `host.yaml` reads the file. The `ros2` node records `FASTDDS_DEFAULT_PROFILES_FILE` and `FASTRTPS_DEFAULT_PROFILES_FILE` where the operator's sourced shell names it.

A package whose ROS 2 installs another way than Ubuntu's ships its recipe as `ros2.yaml` in its directory, as the Modalix package does. Its node wheel carries the file. No key of `host.yaml` reads the file. The `ros2` node's install takes it whole in place of the node's own recipe, Ubuntu's, so a key the file leaves out is absent.

| `ros2.yaml` key | Holds |
|---|---|
| `setup` | the distribution's setup file, as `/opt/ros/{distro}/setup.bash` |
| `source` | the URL of the apt source package that adds the distribution's repository, with `{codename}` for the OS release's codename |
| `packages` | the apt packages that install the distribution from that repository |
| `command` | the operator's command that installs the distribution where no `source` stands, a list of words. A leading `~` is the operator's home |
| `installer` | the command that installs the program of `command`, named where `command` does not run |
| `build` | the camera node's build packages, as apt names them |
| `optional` | the packages the camera node builds without where they are missing, as the Foxglove ones |

`setup` and `source` each hold one text, and every other key a list of words. The install refuses a file that does not read as YAML or holds no mapping of these keys, before any step runs. It also refuses another key, or a key of another shape. The refusal names the file and why, then `correct it, then nxs install`.

A `{distro}` hole in any key is the distribution. The node builds in the distribution the operator's shell sourced, else the one `system_package` names for the machine's release. With neither, `nxs install` refuses and names the step `source <setup>, then nxs install`. The refusal ends the install, and no install program after the `ros2` node's runs. On a host whose `system_package` names ROS 2 for no release, only `nxs install ros2` refuses so. There `nxs install` with no node named says `ros2: not installed`, the refusal and `source <setup>, then nxs install ros2`, and goes on.

ROS 2 is installed only where the shell sourced none and the `setup` file is absent. The tool then installs `source` and `packages` from it, else it runs `command` at the terminal. A recipe with neither is refused with `install ROS 2 <distro>, then nxs install`. A recipe with no `setup` installs no ROS 2 and is refused where the shell sourced none.

The build runs in the shell's environment, else in the `setup` file's. Where the host has apt, the `build` packages the build misses are installed in one step. The missing `optional` ones follow, and a failure of theirs is said and the build goes on. A host that names no frame library installs no `ros2` node.

Each key holds one type, and the tool refuses a key of another type and names the file. It refuses a missing required key with the file, the key and the allowed keys. A file written to a later MINOR of the tool's MAJOR is read, and each key the tool does not know is one line. A file of the tool's own MINOR or an earlier one with an unknown key is refused, and so is a file of another MAJOR.

### 11.2 A connector's rows

A connector's `rows` are its receiver's limits. Each key is the suffix of a row the description states, so `lanes` of `cam0` is the row `cam0_lanes`. A refusal prints the declared row and the connector's row with both numbers, as `nxs-hub-cam0.csi_lanes 4 into host.cam0_lanes, which takes 2`.

| Key | The receiver's limit |
|---|---|
| `lanes` | the data lanes it takes |
| `rate` | the lane rate in Mbps, `[floor, ceiling]`. A link runs at the ceiling unless the declaration pins its rate |
| `vcs` | the count of stream places it carries, one a virtual channel |
| `clock` | the clock lane's modes, `continuous` and `non-continuous` |
| `embedded` | the virtual channels a source may park embedded-data lines on, `[floor, ceiling]` |
| `pclk` | the pixel clock a source may state, in kHz, `[floor, ceiling]` |
| `frame_gap` | the longest frame period it takes, in µs, which sets a link's lowest rate |
| `formats` | the pixel formats it takes at once |
| `isp_sizes` | the sizes `[width, height]` its ISP opens a colour context at |
| `data_type` | the CSI-2 data types its frame library opens a session on, one code or a list. A code is a number, as `0x2B`, or its name in `Csi2DataType`, as `RAW10` |
| `table_formats` | the pixel formats a port's boot table carries |
| `phases` | the Bayer orders it takes, `rggb` among them |
| `exposure_loops` | the auto-exposure loops its frame library runs at once, a count of 1 or more. A link runs one unless a declared gain locks it, it follows its pair's gain or an NXS Module owns its port |
| `driver` | who drives the NXS Hub behind it: `nxs`, or `kernel`, a kernel driver that owns the SerDes |

A row's form is its value's form. One value is a row of that value alone. A list of words is an enum labelled by the words, and a list of sizes an enum labelled `<width>x<height>`. A list of numbers is an enum of the numbers, and for `rate`, `embedded` and `pclk` a span.

A row of words is always a list, a list of one word too, as `clock: [continuous]`. Only `clock`, `phases`, `data_type` and `driver` take words. `isp_sizes` takes a list of sizes and no other form, and no other row takes sizes. A value of another form is refused when the package loads, in one line that names the row.

A connector that states `exposure_loops: 1` refuses a port at `nxs compose` whose capture records leave two loops running. In free run the NXS Hub's declared gain and exposure hold each link, and its record runs no loop. Under frame sync its declared gain locks a pair of one sensor kind that takes the pulse. A synced pair's follower takes link A's gain, through a gain connection from link A's `gain` into link B's `gain_in`. The follower stands where the pair is of one sensor kind at two addresses, with a camera door on each link. An NXS Pod has one, and so has an NXS Camera.

A port whose NXS Hub's bus an NXS Module masters runs no loop. A gain connection copies nothing where a camera of the pair has no camera door. Each camera then runs its own exposure loop, and `nxs compose` says so in one line. It reads `cam0: camera-cam0-b does not follow the gain of camera-cam0-a: camera-cam0-b has no NXS Pod, so each camera runs its own auto exposure`. The NXS Hub's declared gain needs no copy and holds both cameras, so beside it no line comes.

The refusal names both numbers, `cam0: auto exposure runs on links A and B, 2 loops, and host.cam0_exposure_loops is 1`. Under it stand the ways out that compose, each judged by composing the port with it on the host's rows. They are the NXS Hub's frame sync, its gain and link A alone. The gain stands alone under frame sync and beside the NXS Hub's `exposure` in free run. Link A alone takes `sync_source: free` under a frame sync.

### 11.3 Boot files and system files

`boot` names the files a port's boot takes:

| Key | Holds |
|---|---|
| `templates` | the port overlay's templates by name, each the path of its file in the package. `port` is the root and every other a child it joins |
| `name` | the overlay's name without its suffix, a template with `$port`, as `nxs-$port` |
| `shared` | the overlays every port lays beside its own, by name, each a template filled from the host rows alone |
| `loader` | the package's module whose `loader(package)` installs the boot files and reads the booted state |
| `base` | the base tree a loader applies the overlays to where the boot names none. A loader that reads each boot slot's own tree takes no `base` |

A template's hole is `$name` or `${name}`. A hole written `${name?}` keeps its line only where `name` has a value, and the line goes where it has none. A `$` that names no hole is refused. A hole no value fills is refused with the template named.

A port's values are its name, `port`, its staged rows by their suffix, as `lanes` and `rate`, its connector's `boot` facts and the host rows. A number fills a hole in decimal. A truth is 1 or 0, and a list fills no hole. The slot function's values are laid over the port's. A line that stands only for a flag takes a slot value: the empty word keeps the line, and no value drops it.

Every template but `port` is a child, and two names may share one file. A hole that names a child takes the child rendered once per row of its rows, each row's values laid over its parent's. Each rendering loses its closing line breaks, and the renderings are joined one per line. Where only white space stands before the hole on its line, each later joined line that is not empty starts at the hole's column. A child may hold another child's hole, never its own. A child with no rows joins nothing.

The tool gives the rows of two children. `mode` joins once per row of the port's capture table, with that row's fields and its `index`. `channel` joins once per stream, with its `index`, `vc`, `addr` and `part` in decimal and its node's `form` as a word. A port that carries no stream joins no `mode`. The slot function gives the rows of every other child, and may replace these two. A value in another form, as an address in hex for a node's name, is the slot function's.

The overlays `shared` names are rendered with the port's overlay and lie beside it in the generation. `fixtures/base.dts` stands for the booted tree a port's overlay lands on, the shared overlays' nodes in it. The conformance run applies a port's overlay alone to it.

The package's module `slots` may offer the slot function, `slots(package, solved) -> (values, rows)`. `values` gives a hole's value by its name. `rows` gives a child's rows by its name. They are a list of mappings, or a function of the values the child joins into that answers them. `solved` is the port as the solve left it, each member an attribute. `staged` and `settled` are keyed by name, and `heads` and `controls` by the stream place, a number:

| Member | Holds |
|---|---|
| `port` | the connector's name |
| `connector` | the connector's `name`, `bus`, `rows` and `boot` as `host.yaml` states them |
| `staged` | the owner's staging by row name. It holds `<port>_lanes`, `<port>_rate` and each pinned capture node `<port>_<output>_node`. For each stream place k it holds `<port>.vc<k>`, `<port>.door<k>`, `<port>.part<k>`, `<port>.address<k>` and `<port>.rate_mfps<k>` |
| `settled` | what the solve settled on the connection, `lanes` and `rate_mbps`, with `clock_mode` (`ClockMode`), `embedded_vc` and `pclk_khz` where the connection states them |
| `streams` | each stream in place order. It holds its place `index`, its virtual channel `vc` and its head's `part` (`SensorPart`). It also holds `addr`, the address its node answers at, and its node's `form`, whose `value` is `door` or `passive`. Each stream is an object whose members are attributes |
| `lanes` | the boot table's lanes, the declared ones, which stand on a port that carries no stream too. An endpoint's cells take `settled["lanes"]`, 0 on such a port |
| `table` | the port's capture table |
| `pool` | the sensors the capture table pools |
| `direct` | true where a camera's own lanes reach the connector, with no NXS Hub between |
| `heads` | each stream place's head mode table, by the place. A place whose head's image the root's graph image lacks has none |
| `controls` | the rows each passive stream place's node offers as its controls, by the place |

A head mode table in `heads` is the `CAMERA_MAP` record's mode table, a row of 16 bytes per mode in the mode order (§4.5). A row of `controls` is six numbers. They are the mode's index in the table, the row id, `MIN`, `MAX`, `STEP` and the default. For each mode the exposure row, `EXPOSURE_US`, and the gain row, `GAIN_MDB`, come first, in the camera's `PARAMS` order. Each takes its values from that record. The mode's `LINE_TIME_NS` row follows, its line time as `MIN`, `MAX` and the default, and a `STEP` of 0.

A package whose `boot` names no loader changes no boot, and its boot files lie in the generation alone.

The package's module that `boot.loader` names offers `loader(package)`, which answers the package's loader. A module that is missing or offers no `loader` is refused with its file. The tool reads these members of the loader:

| Loader member | When the tool reads it | What it answers |
|---|---|---|
| `change(port, files, declared)` | in `setup` on the root, in `boot`, and where the tool judges the running boot | the change that installs the port's boot files |
| `state()` | where the host page and the host node's report read the booted state | a mapping of `entry`, `overlays` and `ports` |
| `entry(fdt)` | at `nxs compose` before any root, and where no declaration stands and no camera bus is booted | the change of the host's own boot entry, outside any port's |
| `NAMES_FDT` | at `nxs compose --fdt` | true where the boot entry names a base device tree |
| `stamps(path)` | where the tool dates a wanted file of `wanted` by its time | the machine's paths whose last write dates `path`, as both copies of an environment its writer writes one of. A loader with no `stamps` dates `path` by itself |

`files` holds the boot files of the port and of each declared port beside it, by name. `declared` names the generation's declared ports, None for every port the entry names. Each declared port's change installs the same entry. A port's act is named `<host>-boot-<port>`, and the host's own `<host>-boot`.

A change is the `Change` of `nxs.host.boot`:

| Field | Holds |
|---|---|
| `act` | the privileged act that leaves `wanted` installed: its `name`, its `files` and `modes` by path, and its `commands`. It is empty where nothing differs |
| `wanted` | the whole wanted state by the machine's path, changed or not, in the bytes the loader installs. A state a command sets is keyed by the file that holds it |
| `installed` | what stands at each path of `wanted`, None where nothing does |
| `lines` | what the loader says once the act applied |
| `dropped` | the lines of `lines` that name an entry the change leaves out, said as `setup` stages the act. Empty by default |

`setup` stages the act as its run's root step where the machine holds a wanted file and an installed one differs, and answers `NXS_EREBOOT`. Where the files stand, it judges whether the running boot took each one. A file that waits and that no boot saw land is recorded as landed in this boot, so the next boot takes it.

`boot` applies the act itself and says `boot table installed` and the `lines`. At `nxs compose`, `nxs up`, `nxs <port> run up` and a set that brings the port up, the session takes `setup`'s root step through `sudo`. The step's line reads `<port>: <files> hold another boot table than the generation's`. One file reads `holds`.

`state()` names the boot entry's label in `entry` and its overlays in `overlays`, which the host page prints. `ports` maps each connector's name to its booted `lanes` and `modes`, which the host node's report prints. The report prints each mode's `index`, `width`, `height`, `bit_depth`, `lanes`, `vc`, `max_fps` and `pool`. A key the state leaves out reads as none.

A loader with no `entry` makes no change of its own. An `entry` that raises `InfeasibleConfig` fails the compose with `host: <reason>` and its steps. Where the step of `entry`'s change is done, or all of `wanted` stands once it ended, the compose keeps its generation for the reboot. The compose asks `entry` again for that. A loader whose `NAMES_FDT` is false or absent refuses `--fdt` with `the <host> host's boot entry names no device tree`.

`system` names the files `nxs install` writes for the operator, the user who runs `nxs`:

| Key | Holds |
|---|---|
| `files` | each absolute installed path, mapped to the package's file, as `/etc/udev/rules.d/99-x.rules: system/x.rules`. Each file is a template whose one hole is `$operator` |
| `modes` | an installed path's mode as four octal digits, as `"0440"` |
| `commands` | the commands run after the files, in order, each a list of words |

`nxs install` writes the system files and the system package in one privileged act. At a terminal sudo asks once. With no terminal the tool prints `<what> needs root, and no terminal can ask` and the one command that applies the act.

### 11.4 Roles

A host program is `program(run) -> int`, which answers 0, `NXS_EREBOOT` (1025) or a negative errno. `view` alone answers a command line. The tool's host layer holds a body for `setup`, `boot`, `up`, `install` and `view`. The package's module `programs` lays its own over them by role name, and a listed role with no body is refused. `programs` takes its roles in any order, and the host's reference page lists them in that order. The tool's own order is `setup`, `boot`, `up`, `recover`, `view`, `install`.

| Role | Where it runs | What it does |
|---|---|---|
| `setup` | on the root, before the links | judges the boot, the system package's version and the access to the buses, and writes nothing |
| `up` | on the root, after the links | sets the capture stack, writes each link's capture record (§9) and checks the delivery. Behind an NXS Hub it runs first once for each camera link, for the link's resource. Such a run answers 0 and marks the link as reached, and the port's own run checks the reached links alone |
| `recover` | on the root, for a consumer row that names it. No row of this release does | starts the capture stack again |
| `install` | by `nxs install` and `nxs host run install` | installs the system package and the system files |
| `boot` | by no command of the tool, since `setup` stages the same act as its root step | installs the boot files where they differ, in one privileged act |
| `view` | in the tool, by `nxs host run view <port>` | answers the command line of the run's link's window, `gst-launch-1.0 nxssrc` on the link into the sink chain of `frames.sink`. Where the package states none it refuses, naming that key and the `gst-launch-1.0 nxssrc` command that ends in the operator's sink chain |

No role runs on every tick.

`nxs host run view` starts each window's command line as a child process of `nxs`, all of them before it waits for any. Before any window it refuses, exit 2, where the host's `PATH` lacks `gst-launch-1.0` or `gst-inspect-1.0`, naming the program. It refuses the same way where `gst-inspect-1.0 --exists nxssrc` finds no `nxssrc`, naming the `gstreamer` node, with `nxs install gstreamer` under it. Ctrl-C sends SIGINT to each window, waits for each and exits 0. A second Ctrl-C kills the windows left. Without Ctrl-C the command exits 0 where each window ended 0, else 1 with one line per other window, `cam0/A: its window ended with status 1`.

The package's module `programs` may offer three hooks beside its roles. None is a role, and the `programs` list names none:

| Hook | When the tool calls it | What it answers |
|---|---|---|
| `kernel(package)` | in `setup`, and after `install` | a `Finding` of `nxs.finding` that names the running kernel where it is not the system package's build, with the step that boots that build. None where the build runs |
| `report(package, solved, seen)` | where the tool reads the host node's report of a root, as `nxs describe` prints it | a mapping of `capture_ids`, each channel's capture id by its virtual channel, and `tuning`, the port's installed tuning files or None |
| `ready(package, solved)` | twice a second while a port waits on a refusal at the host's own step, `setup` or `up` | 0 where the host's capture stack serves the port, a negative errno where it does not yet. An answer of no and then one of yes brings the port up again |

`setup` refuses the port with the finding's fact and steps. `install` says the finding and answers `NXS_EREBOOT`. `solved` is the port of §11.3, and `seen` the root the report reads. A package with no `kernel` judges no kernel. A package with no `report` reports no capture ids and no tuning. A port refused at the host's step of a package with no `ready` waits for a device's event.

### 11.5 Frame sources

`frames` names where a link's frames come from:

| Key | Holds |
|---|---|
| `source` | `v4l2-raw` for a plain V4L2 capture node, or `v4l2-isp` for one behind the host's ISP, both read by the tool's V4L2 library. Any other name is the package's own library in its directory for the machine, `<machine>/<source>`, which exports `NXS_FRAME_SOURCE_ENTRY`. A library built per release lies at `<machine>/<release>/<source>`, and the install lays the running release's at `<machine>/<source>`. `<machine>` is the machine's architecture, `aarch64` or `x86_64`, a directory of the package |
| `data` | the library's data directory, a path in the package's own directory, or in the state store where it starts with a `$state` hole |
| `depth` | the frames a consumer holds at once. The frame library reads its count from the capture record, so a package whose library takes one states it in `record` too |
| `sink` | the GStreamer chain after `nxssrc !` that the `view` program shows a link in. The `jetson`, `modalix` and `linux` packages state `videoconvert ! autovideosink`. On `linux` a mono link's window shows its frames. A colour link's image there is `bayer_rggb8`, which `nxssrc` hands on in no form, so its window ends with `nxssrc`'s own line |
| `restart_ms` | the wait for a first frame before a consumer restarts the port's output. A host whose consumers start a port together (`starts_port_together`) has the lone start in its place |
| `encoding` | the encodings the library hands a `color` and a `mono` part out in, each list in the camera's order |
| `starts_port_together` | `true`: a consumer starts its link alone behind one closing of the NXS Hub's gate, with the port's other cameras parked |
| `gate_settle_ms` | the rest of the lanes after each switch of the gate |
| `stand_in` | `true`: a lost link of a pair of one kind takes the other link's stream while it is down. Absent is `false` |
| `record` | the host's own lines of each link's capture record, by key in order. A `$state` hole names the state store and a `$camera_id` hole the link's capture id. `record: true` makes the record name its own path |
| `pair` | the lines a link of a synced pair adds to its capture record |
| `head_image` | `true`: the frame library runs the camera's image on a bare head's passive node, and the capture record names it in its `image` key (§9). Absent is `false` |

The `nxs_frame_source` table a frame library exports is §9's and does not change.

A host lands in two directories of the source tree, and no shared file names it. Its package is `sdk/hosts/<host>/`, with its `host.yaml`. Its frame library's sources are in `src/nodes/<host>/`, beside two files. `frames.cmake` defines the library and registers it with `nxs_frame_library`, which adds it to the build's `nxs-frame-libraries` target.

`cross-build.json` states what the library's cross build needs beyond the toolchain. `fetch` lists the packages to fetch, each an object with its `url` and its `kind`. A `deb` entry, the default, is a Debian package. A `tar` entry is a source archive for a vendor that ships its headers in a source tree. An entry that also states `sha256` is checked against that sum before it unpacks. A sum that differs stops the build with `frame-build-inputs: <package>: its sha256 is <sum>, and the inputs state <sum>`.

A `deb` entry without `sha256` unpacks unchecked. A `tar` entry without one stops the build with `frame-build-inputs: <node>: a tar entry states its sha256: <url>`. A source archive unpacks into the same tree as a Debian package, and a member that would land outside the tree stops the build. The unpack runs under the `data` filter of Python's `tarfile`, which Python 3.12 has. A Python without the filter stops the build. Every entry of `fetch` is read before the first one is fetched.

`headers` is where the headers lie in the unpacked tree. `cmake` lists the configure's arguments, with `{headers}` for that path and `{tree}` for the unpacked tree's root.

A library that runs on several releases of its host's system states each release's packages under `releases`, by the release's name. Each release's packages unpack into a tree of their own, and a release whose packages are those of `fetch` shares the build's tree. `{releases}` stands for each release's name and headers, `<release>=<headers>`, joined by `;` in the order of the releases' names.

A library built against one release's headers reads another release's interfaces at its own offsets. So the Jetson's build makes one `libnxs-argus.so` for each release `host.yaml` names, from that release's headers. Each lies in the directory of the release's name, and `frame-libraries.txt` names it there. The host's wheel carries it at `<machine>/<release>/<source>`, and the wheel build stops where a release has none. `nxs install` lays the build of the release the host runs at `<machine>/<source>`, the path the tool loads.

### 11.6 The conformance run

Every host type passes one run on fakes, from `sdk/`:

```sh
python3 -m conformance.run --fakes
```

Each case solves a locked rig profile on each host type, composes its port and renders its boot files. It runs the port's up schedule on a scripted bus and reads each link's frames from the test frame library. A case whose last stage no command of the tool reaches on fakes ends `unreached`, and the run counts it apart and prints that stage. The rig run reaches the stage and judges it. Each host package's `tests/expected.yaml` lists the cases that host correctly refuses, and its `tests/known.yaml` the cases that still fail. `known.yaml` is empty at a release tag.

## 12. Limits

| Quantity | Value |
|---|---|
| Release (`RELEASE`) | 1.4.0, the bytes `01 04 00 00` (§2) |
| NXS image format version (major.minor) | 1.4, the product's major and minor |
| I²C target addresses | `0x30`, the NXS Pod door, and `0x31`, the camera door (§4). `0x36` is reserved for an NXS Module's main door on an NXS Hub's bus |
| Register pointer | 2 bytes. A read that starts below `0x0100` latches the header, `MAP_LATCH_SIZE`, 256 bytes (§3.3) |
| Write | 256 data bytes after the pointer, 64 staged cells (§3.1) |
| Map span | `0x0000` to `0xFFFF`: the header and the regions its table names (§4) |
| Region table | `REGION_TABLE_MAX`, 16 entries of 8 bytes (§4.3) |
| Rows a door's cells hold | `ROW_CAPACITY`, at most `ROW_CAPACITY_MAX`, 1024. `POD_ROW_CAPACITY`, 64, at both doors of an NXS Pod (§4.4) |
| Description | `DESC_SIZE` bytes, read through a window of `DESC_PAGE_SIZE`, 32768 bytes, page by page (§4.5) |
| Personalities per door | 8, the trailers of its description, an NXS Pod's own trailer among them (§4.1). One camera personality, since a door serves one camera (§6.13) |
| Upload and firmware chunk | 128 bytes of data after a 4-byte cursor (§6.1, §7.3) |
| Cyphal file-pull chunk | 256 bytes |
| Update slot capacity (firmware image) | 221,184 bytes, the 220 KiB update slot minus 2 KiB of bootloader swap bookkeeping and 2 KiB of swap working space. An NXS Pod's, the one device the 1.4 tool updates (§7.1) |
| Sample record | 128 bytes (18-byte header + ≤ 110 data bytes, §6.3) |
| Sample FIFO | 2048 bytes of records, 10 bytes of header per record, burst read ≤ 256 bytes, the `fifo_depth` row 0–255 records (§6.3) |
| Personality bytecode | ≤ 4096 bytes for a loop and for entries. A schedule ≤ 8192 bytes, the host executor's budget |
| Serialized personality image (header + descriptors + bytecode) | ≤ 8192 bytes |
| Serialized schedule image in an NXS Module's store (§6.13) | ≤ the NXS Module's row `store_max`, 8192, 16384 or 32768 bytes. 32768 is the most a schedule image takes |
| Personality / parameter / output-field / port name | 15 characters, in a 16-byte field |
| Unit string | 6 characters, a row's `UNIT` and a `PRESENTATION` entry's (§4.5, §6.6, §10.1) |
| Value name | 31 characters, in the `PRESENTATION` record (§10.1) |
| Parameter rows per personality | 16 in a personality image. The NXS Pod door serves at most `POD_ROW_CAPACITY` rows, the running personalities' and the device's together. The camera door serves the camera personality's alone (§4.5) |
| Parameter value set | 16 inline values, 8 when a value passes 16 bits. A longer enum carries its values in a `ROW_VALUES` record (§4.5) |
| Patch sites per parameter | 2 |
| Output rows per personality | 16 |
| Port rows per image | 32 (§10.1) |
| Communication profiles per image | 3 |
| Store sockets | `STORE_TABLE_SOCKETS`, 32, listed in `STORE_DIRECTORY` and `STORE_DIRECTORY_UPPER` (§6.5). An NXS Pod has `CAMERA` and `CLICK`, an NXS Module `SCHEDULE` and `IMAGE_0` to `IMAGE_4`. A module of 32 sockets adds `IMAGE_5`, `SCHEDULE_1` and `FILE_0` to `FILE_15` |
| Camera program bundle | ≤ 4096 bytes, ≤ 48 sequences, ≤ 16 programs, ≤ 14 sequences per program (§6.11) |
| Descriptor trailer | ≤ 8192 bytes in a loop or an entries image, ≤ 32768 bytes in a schedule image (§10.1) |
| Schedules per graph image | 32, each of 64 steps at most (§10.1) |
| Resources per graph image | `GRAPH_RESOURCES_MAX`, 8 (§10.1) |
| Port Context | `CONTEXT_SLICES_MAX`, 32, slices, one per block, and `CONTEXT_POLICIES_MAX`, 32, policy entries, in 2048 bytes (§6.15). A root of 32 blocks composes while its programs fit `GRAPH_PROGRAMS_MAX`, 128, and its trailer the 32768 bytes of a schedule image |
| Mode table | 16 modes (§4.5) |
| Camera program write retries | 5, 50 ms apart, for a run. 2, 1 ms apart, for an apply (§6.11) |
| Commit window | `RUN_MS`, read before `COMMIT`, then one `STATE` read (§6.4) |
| Command queue depth (I²C) | 8 |
| DFU staging erase stall | 2.42 s typical, 2.69 s at worst |
| Session stale window | 5 s of holder silence (§6.1, §7.3, §7.5) |
| Watchdog timeout | 3 s for the application. A 30 s window fed by the bootloader during a swap and in recovery |
| Self-confirm window | 1 s of healthy execution with the host link initialised (default build, a build option, §7.2) |

### Cyphal node

Limits of the Cyphal stack, fixed at firmware build time.

| Parameter | Value |
|---|---|
| Allocation arena | 8192 bytes |
| Allocator exhaustion | the transfer is dropped and the out-of-memory diagnostic counter increments |
| CAN RX queue depth | 16 frames |
| TX queue capacity | 16 frames on FD profiles, 64 frames on Classic profiles, where the same responses span ~8× more frames |
| Subscriptions | 12 |
| TX transfer deadline | 1 s from the transfer's push. A reply counts it from its own push, however long its command ran |
| File-pull read timeout | 1 s |
| Store command reply wait | 32.768 s, the host's wait for the reply to a save, a delete, a clear or a persist. On I²C it bounds the verdict in `CMD_ERROR` |
| File-pull retries | 5 |
| Cyphal/serial single-frame payload | 512 bytes (buffer size, not a protocol ceiling) |
| Node-ID (compiled default) | 125. A commissioned node-ID persists on the device and overrides it |
| CAN MTU | 64 bytes on FD profiles, 8 bytes on Classic profiles |
| CAN bit-timing profiles | FD 1M/4M (default) and 1M/2M, Classic 1M, 500k, 250k, 125k, with sample points fixed 0.875 / 0.750 |

## 13. Error reporting

`VM_ERROR` (`0x0021`) reports the VM error byte, synced from `vm_status`: 0 when healthy, otherwise the code the faulting personality raised. The compiler's own codes are these. 17 is `TIMEOUT`, a `read_n`/`read_until` deadline, and 18 is `MISMATCH`, an `expect()` byte mismatch. 0xC0 is `WHO_AM_I_MISMATCH` and 0xC1 is `COMPANION_MISMATCH`. A personality may raise any other value as its own code.

Every other VM fault leaves the byte 0. `VM_STATE` = 2 with `VM_ERROR` = 0 is a fault the map cannot classify (`VM_IO_ERRORS` counts the I/O ones). `STATUS` bit 1 mirrors the VM error state (`VM_STATE` = 2), not the byte. When a personality code raised the fault, `VM_STATE` = 2 with `VM_ERROR` gives the detail.

`CMD_ERROR` (`0x0042`) reports host command results, the calibration commands (§6.9) included, as a positive errno. It reads `CMD_ERR_PENDING` (`0xFF`) from enqueue until an async op resolves (§5). The two registers have disjoint writers: a `vm_status` update can never overwrite a command result, and a command can never mask a VM error. A completing calibration procedure latches its verdict here too, but only while it holds the session. The store and DFU commands refuse to run alongside a session (`EBUSY`), so a procedure and a command result cannot collide. A command issued while a host-commanded procedure runs therefore reads `EBUSY` and retries rather than reading someone else's answer.

The boot-automatic gyro window (§6.9) refuses nothing: the pass yields to the claim and the command runs. Beyond each backend's own errnos (flash, store, validation), the transfer protocol reports:

| Errno | Value | Meaning |
|---|---|---|
| `EBUSY` | 16 | a session is live: another upload, a firmware push, a file session or a calibration procedure holds the device. `ACTIVATE` while a bring-up runs on an NXS Module, whichever socket's (§6.13) |
| `EPROTO` | 71 | a zero-size announce. A configure whose personality raised an error code of its own |
| `EFBIG` | 27 | the announced size exceeds the staging buffer. A camera run whose program is larger than the camera runner holds. A chunk past a FILE socket's `file_<n>_max` (§6.14) |
| `ENODATA` | 61 | `LOAD` on a stage short of the announce, where bytes were lost in transit. `SAVE` with no image loaded. `DFU_FINISH` before any chunk was accepted, or when the image's declared length runs past the staged bytes |
| `ENOEXEC` | 8 | `LOAD` on bytes that are not a valid personality image. `DFU_FINISH` on staged bytes that are not an MCUboot image |
| `EBADF` | 9 | `ACTIVATE` on a corrupt image, or a configure of a `CAMERA` socket whose cam personality does not parse |
| `EACCES` | 13 | a camera run whose personality is sealed under another key than the NXS Pod's firmware holds, refused before any instruction runs. The NXS Pod's log names both keys by kind, `'Imx900': sealed with the release key, and this NXS Pod holds the development key (EACCES)` |
| `EFAULT` | 14 | a camera run whose personality's program faulted, at an instruction the run's other errnos do not name. The NXS Pod's log names the VM's error and the instruction's address, `'Imx900': VM_INVALID_OPCODE at pc=0x0000 (EFAULT)` |
| `ENOSPC` | 28 | a DFU chunk that would run past the update slot's capacity (§12), or a model chunk past the partition (§6.14). A `SAVE` the flash cannot hold beside what the store keeps (§6.5) |
| `ENOENT` | 2 | `SESSION_ABORT` with no session to release. `DFU_FINISH`, `FILE_FINISH` or a `DFU_CHUNK` write with no session open (no `DFU_BEGIN`, or the session was evicted as stale). `ACTIVATE` or `DELETE` naming an empty socket or one the device does not have. `FILE_BEGIN` or `LOAD_TO_SOCKET` naming a FILE socket that takes no file (§6.14). `ABORT` with no commit in flight |
| `EAGAIN` | 11 | the command was dropped at a full device queue before dispatch, so retry |
| `ENXIO` | 6 | a camera run whose personality names no I²C address or bus profile for its sensor |
| `ENODEV` | 19 | `CALIB_PERSIST` or `CALIB_RELOAD` with no calibration bank |
| `EINVAL` | 22 | a commit that breaks a rule (§6.4), a malformed calibration record. `FILE_FINISH` or `LOAD_TO_SOCKET` of a file of another kind than the FILE socket takes (§6.14) |
| `ENOTSUP` | 134 | `LOAD` and `SAVE` of an image of another format version (§10.1). The host reads it as `the NXS Pod does not take this image: it needs a newer firmware (nxs <nxs-pod> run firmware <file>)`. `LOAD` or `SAVE` of a schedule image on an NXS Pod (§6.13). `ACTIVATE` on a socket of another format version, which the host reads as `the socket holds a personality image of another format version; reinstall it: nxs compose`. A cam personality whose I²C profile tops out below the NXS Pod bus's clock. The bus is shared with the register-map target and cannot be slowed for the run. A model stage write, `FILE_BEGIN` or `FILE_FINISH` on a device with no model partition and no FILE socket (§6.14). At load, a sampling personality with a windowed row and no GATE row. At load, a cam personality with a windowed row, or a gated one without an `action` parameter |
| `EIO` | 5 | a camera run's register operation failed past its retries (the sensor stopped answering the NXS Pod). `FILE_FINISH` on a partition whose hash is not the staged one. A `LOAD_TO_SOCKET` pull whose bytes miss the digest it carries (§6.14) |
| `ETIMEDOUT` | 116 | a camera run's hard `POLL_REG` did not match within its timeout |
| `ETIME` | 62 | a camera run reached its bound (§6.4) |
| `EILSEQ` | 138 | a camera run's register read did not match the value its personality expects |
| `ECANCELED` | 140 | a camera run was aborted |
| `EBADMSG` | 77 | a calibration fit that failed its self-check |
| `ESTALE` | 133 | a commit whose socket took another personality between the commit's acceptance and its run. The device reloads the rows |

The values are the device's own. Six differ from Linux's numbering: `ETIMEDOUT`, `EILSEQ`, `ECANCELED`, `ESTALE`, `ENOTSUP` and `EBADMSG`. A Linux host translates them by this table.

A failed commit reports in the map's `ERROR` cell (§4.1). It reads `EINVAL` for a commit §6.4 refuses. It reads `EBUSY` for a valid sampling or device set another transport holds off (§7.5). It reads `ESTALE` for a set whose socket took another personality. Otherwise it reads the errno of the run that failed, from the table above. An attempt that a moved `DESCRIPTOR_EPOCH` ends is the host's own verdict, and no cell of the device changes (§6.4).

### 13.1 Fault counters

Six counters record faults the device absorbs without failing a command. A seventh counts the RUN commits accepted, and `RESET_CAUSE` holds the reset cause of this boot. Two cells hold an errno instead of a count: the measure loop's latest absorbed I/O error, and the failed transfer before the latest heal. Each fault counter saturates at 65535. They are should-be-zero counters, so a saturated value stays sticky evidence instead of wrapping back to a healthy-looking number. A host reads deltas across its observation window.

On I²C they are the sixteen u16 cells at `DIAG`, the `DEVICE` region's base plus `0x200`, in index order, read in one transaction. The cells past the named ones read 0.

| Index | Counter | Counts | Cyphal register |
|---|---|---|---|
| 0 | `DRDY_COALESCED` | sample intervals missed because the VM was still busy when the sensor signalled data-ready. Counts from the personality load, and only once the personality has begun waiting, since an idle data-ready line registers nothing. Refreshes at the ~100 ms status cadence | `aliensense.nxs.drdy_coalesced_count` |
| 1 | `INGRESS_REJECTS` | host commands rejected by the transport arbiter (§7.5), counted at reject time | `aliensense.nxs.ingress_reject_count` |
| 2 | `QUEUE_OVERFLOWS` | host writes dropped at a full I²C command queue (§3) | — |
| 3 | `VM_IO_ERRORS` | measure-loop I/O errors the VM absorbed (~100 ms cadence) | `aliensense.nxs.io_err_count` |
| 4 | `PROBE_FAILURES` | entries into PROBE\_FAILED, one per run whose first probe attempt failed (~100 ms cadence) | `aliensense.nxs.probe_failed_count` |
| 5 | `RUNS` | RUN commits accepted since boot, untouched by a refused one. A count, not a fault, wrapping past 65535 | — |
| 6 | `RESET_CAUSE` | the reset cause of this boot as the chip's flags. Bit 0 is the reset pin, 1 software, 2 brownout, 3 power-on, 4 the watchdog, 5 debug, 8 CPU lockup. Read once at boot and then cleared in the chip. A snapshot, not a count | — |
| 7 | `BUS_HEALS` | resets of the host-bus peripheral after a transfer the bus cut (§6.4) | — |
| 8 | `VM_IO_ERRNO` | the positive errno of the latest I/O error the measure loop absorbed, 0 before the first. A NAK or a lost arbitration reads `EIO`, a bus that never went idle `EBUSY`, a transfer the peripheral never finished `ETIMEDOUT`. A data-ready line that never rose reads `ETIMEDOUT` too | `aliensense.nxs.io_errno` |
| 9 | `BUS_HEAL_ERRNO` | the positive errno of the failed transfer that preceded the latest heal, 0 before the first, in the same vocabulary | — |

The two errno cells use the device's numbering, the one `CMD_ERROR` reports in. A host decodes them with the device's table, never with its own: `ETIMEDOUT` is 116 on the device.

The NXS Pod's own report prints the fault counters (§9).

Serial acknowledgements carry the same codes as signed 16-bit results (0 = success, negative = error).
