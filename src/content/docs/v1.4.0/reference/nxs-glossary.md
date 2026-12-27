---
title: NXS glossary
sidebar:
  order: 9
slug: v1.4.0/reference/nxs-glossary
---

Applies to: NXS v1.4 · product version 1.4.x · `nxs` tool 1.4.x

| Document set | |
|---|---|
| [Device Reference](../nxs-device-reference/) | interfaces, performance and limits, shipped personalities, versioning |
| [Interface Description](../nxs-host-interface/) | transports, register map, commands, procedures |
| [Integration & Operation Manual](../nxs-integration-manual/) | design-in, host setup, workflows |
| [Click Personality Reference](../nxs-click-personalities/) | authoring personalities for unsupported sensors |
| [Cam Personality Reference](../nxs-cam-personalities/) | describing camera chains for the camera ports |
| [MCP Tool Reference](../nxs-mcp/) | operating and configuring through an AI agent |
| [NXS Device Interface](../nxs-device-interface/) | what a device serves at its doors, and how a host drives it |
| **Glossary** (this document) | one word for each thing |
| [Technical Specifications](../nxs-specifications/) | capability summary tables |

One word for each thing. Every released document uses a term as this glossary defines it, and a guide defines a term in one sentence at its first use. The Not column lists the words the documents do not use for the thing. The Scope column says where the prose check flags them: `all` in every document, `released` in the released documents and the changelog.

## 1. Nouns

| Term | Definition | Not | Scope |
|---|---|---|---|
| WireSolver | The model of the NXS software. A rig is declared in one file, `suite.yaml`, as blocks and the connections between their ports. The solver settles each physical connection from both ends and the blocks' laws, and the executor runs the result. The tool is `nxs`. |  | released |
| block | A type that describes itself: its ports, its parameters, its laws and its programs. The host, an NXS Hub, an NXS Pod, a camera, a Click, an NXS Module and a Cyphal device are blocks. The tool knows a block from its description alone. |  | released |
| node | One block placed in the declaration, with the parameters it pins. It carries a `type`, which resolves to the block's description. Its ports and its connections say what it does. |  | released |
| declaration | The file `suite.yaml` that names the rig: its nodes, each a type with the parameters it pins in their display form, and the connections between their ports. `nxs compose` realizes it as a generation, which `nxsd` activates at boot. | manifest, manifests, config file, suite file, the topology, a topology, topology file, topology files, declared topology, rig topology, suite topology, node topology, hub topology, default topology | all |
| description | What a block offers: its identity, its ports and its parameters, each with how it reads. The records of the block's image carry it, an NXS Pod serves its own live, and a Cyphal device's registers give its own. `nxs describe <type>` prints it. |  | released |
| port | A block's connection point, with the type and the direction its description declares, input or output. The host's camera connectors, `cam0` and `cam1`, are ports of type `connector`, and an action names a camera chain by its connector: `nxs up cam0`. | source port, source ports, sink port, sink ports | all |
| connector | A port of a block that stands for one cable or board connector, with the typed lines it carries as its members. A connector takes the name of the board's own connector. Every connector that carries a CSI-2 link is `csi`, and a host's camera connectors are `cam<N>`. The mezzanine between an NXS Hub and an NXS Module is `mezz` on both ends. A member is a port named `<connector>.<member>`, such as the host's `cam0.csi`, `cam0.i2c` and `cam0.reset`. A declaration connects two connectors with one line, which pairs each output member, or bus member, with the input member it feeds. |  | released |
| value port | A port whose type is `value`, a live number of its block. The executor's tick reads an output value port into the Context. An input value port takes the value that another block's output feeds it. | value output, value outputs, output signal, output signals, signal port, signal ports, signals record, signal record, block's signals, blocks' signals, link's signal, camera's signals, program's signals | all |
| connection | A declared path from a port of one node to a port of another, of three kinds: a physical connection, a value connection or a stream connection. The port type says which, and "connection" alone names any of them. The declaration lists all three under `connections`, keyed by the port that feeds. A line between two connectors is one cable, keyed by either connector. |  | released |
| physical connection | A connection between two ports of a physical type: `gmsl`, `csi`, `i2c`, `gpio`, `mikrobus` or `can`. A line between two connectors declares one physical connection per pair of members. Hardware carries it, and the solver settles its attributes from both ends and the blocks' laws. | wire, wires, wired, wiring | all |
| value connection | A connection from an output value port to an input value port, a camera's `gain` into the other camera's `gain_in`. The executor copies the value each tick, and a synced pair's gain is one. | route, routes, routed, signal edge, signal edges, follower route, follower routes | all |
| stream connection | A connection from a `frames` or `records` output to the input of a node that takes the stream, `host.cam0.frames.A` into `ros2.frames`. No hardware carries it, and it solves no attribute. Each one runs the process that takes the stream, and `nxsd` starts it. |  | released |
| frames output | A host's output of one camera link's frames, `cam0.frames.A` for link A of the NXS Hub on `cam0`, or `cam0.frames` for a camera on the connector itself. It feeds the `ros2` node and any encoder. |  | released |
| attribute | A property of a port that its type names: the lanes, the lane rate, the virtual channels or the data type. A parameter of its block states it, the parameter named for the port, `gmsl_a_rate` for the rate of `gmsl.A`. A connector's member takes its connector's name, `csi_lanes` for the lanes of `csi.csi`. The solver settles every attribute that both ends state, per connection. It takes the largest value both ends take, unless one end pins it. The declared range of an attribute is its capability. |  | released |
| parameter | A block's settable value, typed, with a default. The declaration pins it, or the solver inherits it from a peer through a law. A 64-byte row of the block's `PARAMS` record describes it, and `set` and the MCP tools take it. | knob, knobs, param, params | all |
| law | A block's own arithmetic between its parameters, its registers and a peer's values: a line time from a HMAX, an NXS Hub's bandwidth, a SHS from an exposure. The solver runs the laws at compose, and `set` takes a parameter under them. A cam personality takes its laws from its law family. |  | released |
| program | A block's own code, which the executor runs by name when its event holds, or a person runs by hand. `up`, `status`, `recover`, `upload`, `firmware` and `set` are programs. `nxs <node> run <program>` runs one by hand, and `nxs describe <node>` lists those a node offers. |  | released |
| event | What runs a program, one of six kinds. `INITIALIZATION` runs it at the bring-up, as `up`. `PERIODIC` runs it on every tick of the executor, as `status`. `WITNESS` runs it on a watched value's edge, past a debounce and up to a limit, as `recover`. `FORCED` runs it on the ask, as `upload` and `firmware`. `PARK` runs it when the port parks, as `park`. `COUNTS` runs it after a block's `PERIODIC` program at the owner's cadence, as `counts`. | trigger condition, trigger conditions, edge program, edge programs, tick program, tick programs, schedule program, schedule programs | all |
| schedule | An ordered list of steps that a program runs to bring the blocks of a port to a state. A graph image carries up to 32 schedules by name, `up`, `status` and `recover` among them. The executor runs a schedule by its index and knows no name. `nxs compose --dry-run` prints each schedule as its steps. | walk, walks, walked, walking | all |
| step | One line of a schedule: a block, its entry, a resource, the flags and a value, 8 bytes in the graph image. The runner its block names runs it. The NXS Hub's step runs one entry of its personality on the owner. A serializer's step runs one entry of its program through the NXS Hub. An NXS Pod's step reaches the NXS Pod through its doors, and the host's step runs one host program through the owner's host package. A step prints as its block and its entry, the block by its node: `nxs-hub-cam0 remap`, `nxs-pod-cam0-a configure` or `host setup`. |  | released |
| entry | One entry point of a program, which a step runs. The NXS Hub program has 20 entries, `remap` and `vlock` among them, and the steps of its block run them one at a time on the owner. The serializer's program has six. A cam personality's entries run on the NXS Pod, one per commit at its camera door. A VM opcode is an instruction inside an entry, never a step. | phases, hub phase, hub phases, host phase, host phases, host's phases, boot table phase, capture-stack phase, capture stack phase, status phase, power phase, outputs phase, alias phase, lost phase, phase param, phase parameter, a phase of, one phase of | all |
| resource | A port of a block that programs touch, which the executor takes down and brings back, such as the NXS Hub's `gmsl.A`. A step and a program act for a resource, and a block belongs to one. A resource is down when a step of it failed or its readiness value reads clear, a value of its block such as `gmsl.A.locked`. |  | released |
| solver | The engine of `nxs compose`. It settles every connection's attributes from both ends and the blocks' laws, and it compiles each port's graph image. | composer, composers, composition, the compile | all |
| executor | The engine in `libnxs` that runs a port's graph: its schedules, its events and its tick. It runs on the owner of the port's bus, a Linux host or an NXS Module, and it runs the entries of a `vm` block through the VM. | walker, walkers, orchestrator, orchestrators | all |
| VM | The bytecode interpreter. It runs on an NXS Pod for the NXS Pod's personalities, and inside `libnxs` on the owner of a bus for the NXS Hub personality. It runs a sealed image without its source. |  | released |
| the executor's tick | The executor's periodic look at a port. It reads every block's values into the Context, samples the witness events and runs what is due, the join of a link that locks again among them. `nxsd` calls it every half second through `nxs_port_tick`, and an NXS Module that owns its port calls it too. | supervisor's, the supervisor, a supervisor, port's supervisor, supervision, supervise, supervises, policy tick, policy's tick | all |
| Context | The running state of a port's graph, beside its graph image: the port's verdict, the resources the executor took down and a slice of values per block. The executor writes it and the owner keeps it, a file on a Linux host and RAM on an NXS Module (host interface §6.15). |  | released |
| action | One of the six commands of `nxs` that act on the rig: `compose`, `up`, `down`, `describe`, `run` and `set`. `compose` runs the solver and records a generation. `up` brings a port or one link up, and `down` parks a port. `describe` prints what the rig, a node, a port or a type is. `run` runs a program of a node's block, and `set` sets the parameters a run takes, under the laws. | tool verb, tool verbs, tool's verbs, six verbs, nxs verb, nxs verbs, cam verb, cam verbs | all |
| generation | What one `nxs compose` recorded: the declaration, each owned port's graph image, the personalities, firmware and models they pin, and each port's verdict. `nxsd` activates the current one at boot, and `nxs compose --rollback` an earlier one. |  | released |
| derivation | A compiled image and what it is compiled from: the declaration, the node packages' images and the host's description. `nxs compose` derives each owned port's graph image, and `nxsd` activates what it recorded. |  | released |
| graph image | A port's compiled bring-up: its block table, its resources, its schedules, its programs and its connections. Each `vm` block's program is an image of the owner's store, the NXS Hub personality's and each serializer's, named in its block's row. The owner of the port's bus runs the schedules, the host's programs among their steps. |  | released |
| sealed image | A compiled personality, the NXS Hub personality included, as its node package ships it: its bytecode encrypted, run by the VM without its source. |  | released |
| personality | The compiled program for a sensor, a task or an NXS Hub. A Click takes a click personality, a head a cam personality and an NXS Module a module personality. An NXS Hub takes the NXS Hub personality, which the owner of its bus runs. It is an image, in the NXS Pod's store or in the owner's assets, sealed when it ships in its node package. | sensor driver, sensor drivers, sensor's driver, click driver, click drivers, personality driver | all |
| facts | The YAML that states a part from its datasheet: a chip's registers and modes, or a head's datasheet rows. An NXS Hub directory carries the facts of its chips and a cam personality those of its head, each in a facts file. | descriptor pack, descriptor packs, descriptor file, descriptor files, descriptor facts, chip descriptor, chip descriptors, hub descriptor, hub descriptors | all |
| hook | A member of a block that the tool calls: its `describe`, its `options`, its `compose` and its `report`. An NXS Hub directory's hooks are the members of the blocks its node package's entry points name. | flows, the flow, a flow, each flow, its flow, hub flow, hub flows | all |
| host package | The package that describes a host block to `nxs`: its `host.yaml`, its programs, its frame library and the class that implements the host. `nxs` finds it in a node package or under a source tree's `hosts/`. | host plugin, host plugins, the plugin, a plugin, its plugin, host's plugin, the plugins, no plugin, each plugin, every plugin, plugin package | all |
| node package | The wheel that carries one node: a host package, an NXS Hub directory or a personality, `aliensense-nxs-<slug>`. The slug is the model in the node's type, `imx900` for `framos,imx900`. The package names the type it offers. The release's assets carry it, and `nxs install` installs it beside `nxs`. | add-on | released |
| subsystem | A node type that stands for a group of nodes, its body in the node package's drawing. A wheel-built node package holds the drawing as `<type>.nxs`, which the build makes from the author's `subsystem.yaml`, and a source checkout holds the `subsystem.yaml`. The body names the inner nodes and their connections, the ports it shows and the parameters it shows. The tool replaces a subsystem node with its body before it reads the graph, and the subsystem owns nothing. |  | released |
| NXS Hub directory | The directory that describes an NXS Hub to `nxs`: its `nxs-hub.yaml`, the facts files and programs of its deserializer and serializer, its blocks and its carrier defaults. The NXS Hub's node package carries the product's own. An NXS Hub directory owns no cam personality, since every port offers every installed one. | pack, descriptor pack | released |
| NXS Hub | The GMSL deserializer board on a camera connector of the host. It carries two coax links, A and B. It runs no program: the owner of its bus programs it through the NXS Hub personality. | Hub, the hub, deserializer board, des board, GMSL board | all |
| link | One of the NXS Hub's two coax connections, A or B. | coax channel | released |
| owner | The node that masters an NXS Hub's I²C bus, the node that feeds one of the NXS Hub's I²C inputs, `csi.i2c` or `mezz.i2c`. A declaration that feeds both is refused, naming both nodes. Only the owner writes the NXS Hub, its NXS Pods and its heads. |  | released |
| NXS Pod | The sensor computer at the far end of a coax link or on a CAN bus. A document names it NXS Pod in full, never by a shorter form. It carries a mikroBUS socket and a camera head connector. It runs a personality for each sensor it carries, serves samples in SI units, and reads `MODULE_KIND` 1 with a head or without one. | NXS unit, NXS units, sensor module, sensor modules, camera module, camera modules, v2 module, v1.0 module, v2 modules, v1.0 modules | all |
| head | The image sensor board of a camera, the one an NXS Pod carries or one on a link or port without an NXS Pod. | sensor board, camera board | released |
| native head | A head that programs its own sensor and serves the capture cells of the map and its own description. Its cam personality is of the `native` law family and describes the parameters and the modes it serves (host interface §6.12). | FPGA head, FPGA camera, self-programming head | released |
| NXS Camera | A camera built on a native head. It answers the camera door alone, with no NXS Pod door or NXS Pod, and reads `MODULE_KIND` 3. It sits at `0x31` on a connector's own bus, or at its link's camera alias behind an NXS Hub. | smart camera, smart cameras | all |
| NXS Module | The compute module that serves the map as an NXS Pod does, reads `MODULE_KIND` 4 and runs a module personality. Its `mezz` connector takes an NXS Hub's stream on `mezz.csi` and owns the NXS Hub's bus on `mezz.i2c` (host interface §6.13). | smart module, smart modules, the module | all |
| NXS device | A device that serves the NXS Device Interface at one door or more: an NXS Pod, an NXS Module or an NXS Camera. |  | released |
| Click | A mikroBUS board with a sensor, on the NXS Pod's socket. | click board, sensor click | released |
| Shuttle | The mikroBUS Shuttle that seats a Click on the NXS Pod's socket. |  | released |
| host | The computer that runs `nxs` and owns the camera buses: a Jetson, a SiMa.ai Modalix, a Raspberry Pi or a Linux workstation. | host machine, host computer | released |
| passive host | A host that takes an NXS Hub's stream while an NXS Module owns the NXS Hub's bus. It makes no transfer on that bus, and its overlay carries the mode table the camera door would serve. |  | released |
| device node | The node of a Cyphal device on the host's CAN bus or on a Cyphal/serial link, an ESC for one. Its type is the name its `GetInfo` serves, and its own registers give its description. `nxs compose` converges its registers, never its firmware. |  | released |
| row | The 64-byte record of one parameter in a block's `PARAMS` record: its name, unit, id, type, kind, flags, default and values. A door serves the rows of its personalities in its description, and their live cells in the map (host interface §4.5). |  | released |
| presentation | How a parameter's values read: a display unit, a decimal exponent and a name per value where the values have names. The `PRESENTATION` record carries one entry per row. The tool prints a parameter's values from it alone, the gain in dB for a parameter served in millidecibels (host interface §10.1). |  | released |
| pin | A fact a declaration asserts on a node. The identity pins are `address`, `serial`, `firmware` and the `node_id` a device node answers at, and a camera node also takes `required`, `chromacity` and, for a bare head behind an NXS Hub, `host_address`. A pin is not a parameter of the block, and no row describes it. |  | released |
| parameter id | The standard meaning of a parameter, from the locked `ParamId` registry that its row carries. Its high byte is its family: `0` generic, `1` camera, `2` NXS Pod, `3` actuator. Id `0` is a custom parameter, which the host offers by its name (host interface §4.5). |  | released |
| trigger code | The value of a camera's trigger parameter, from the camera family's locked `TriggerCode` registry. `0` is free run, `1` fast, where the pulse width is the exposure, and `2` sequential (host interface §4.5). |  | released |
| commit | On the map, the writes of the staged rows' `STAGED` cells, then the `COMMIT` byte alone, `1` to apply the staged set and `2` to discard it. Its rows share one personality and one kind (host interface §6.4). |  | released |
| kind | How a commit of a row runs, the same three on every device. APPLY writes the value live, RUN re-runs the configure with it, and GATE parks or starts the stream (host interface §6.4). | TRIGGER kind | released |
| store | The flash of an NXS device that keeps one image per socket, beside the device's configuration and its calibration record. A save replaces the image its socket held, and a save the flash cannot hold beside what it keeps is refused, `ENOSPC`. At boot an NXS Pod runs its `CLICK` socket's click personality and serves its `CAMERA` socket's cam personality at the camera door. | slot table, flash store | released |
| socket | One entry of the store, named by the place of the device its image serves: `CAMERA` (0) the head's cam personality and `CLICK` (1) the mikroBUS socket's click personality on an NXS Pod, `SCHEDULE` (2) an NXS Module's graph image, and 3 to 7 the images that graph image names, found by name and CRC-32. A socket the device does not have reads empty (host interface §6.5). |  | released |
| alias | The address an NXS Pod answers at behind a link, 0x32 on link A and 0x34 on link B by default. The NXS Pod node states it in its `alias` and `door` parameters, which `nxs generate` writes. Also the stable name of a camera bus, `/dev/i2c-cam0`, that the udev rule of `nxs install` gives a connector. |  | released |
| rig | The hardware a declaration describes: the host, its NXS Hubs and NXS Pods. |  | released |
| rig profile | A declaration of the rig of one guide, which the assets carry under `/opt/aliensense/profiles/`. `nxs install` types its host node for the host it runs on, and a guide copies it to `/etc/aliensense/suite.yaml`. |  | released |
| assets | The release's node packages, the law families, the NXS Pod firmware, the model assets and the rig profiles, one download versioned with `nxs`. `nxs install` installs the packages and lands the rest under `/opt/aliensense`. | descriptor tarball, asset bundle | released |
| model asset | A trained network a module personality runs. The personality names it by its name and the SHA-256 of its bytes, and the assets carry it under `personalities/models/` (host interface §6.13). |  | released |
| capture stack | The host's camera pipeline from the kernel to the frames an application reads. On a Jetson it is the kernel modules, the device tree, Argus and the ISP. | camera stack, video stack | released |
| boot table | The host's table of boot entries, `extlinux.conf` on a Jetson. `nxs compose` writes one entry in it, labelled `aliensense_gen`, with the device tree overlays of the declared ports. |  | released |
| daemon | `nxsd`, the service that activates the current generation at boot and keeps the ports at it. It calls the executor's tick on each port and runs the ROS 2 bridge of each NXS Pod behind a camera port whose samples are drawn. That bridge keeps the NXS Pod's time. | background service | released |
| degraded | The verdict of a port that runs with a resource down, a link's. The links that locked stream, and the down link's steps wait for a join. `nxs compose` and `nxs up` end 0 on it, and `nxs describe` of the port names the down link. |  | released |
| required | The pin `required: true` on a camera node. Its link must lock, or the port's bring-up refuses. A camera node without it leaves its port degraded when its link does not lock. |  | released |
| chromacity | The pin on a camera node that names the part on its head, `color` or `mono`. `nxs generate` writes it from the part the head's camera door serves. A part the door serves stands over the pin, which serves a head whose door serves none. Without either the camera takes the part its personality declares. A monochrome camera publishes `mono8`. |  | released |
| join | The schedule that brings one down link into a port that runs without it, while the live links stream on. It runs the link's own part of the bring-up for that link alone: its NXS Hub entries, its NXS Pod and its camera. | rejoin, hot-plug | released |
| host program | A program of the host's block that its host package runs: `setup` before a port's links, `up` and `status` after them in a schedule, `recover` on a witness event and `view` on the ask. `install` installs the host's camera kernel package, on `nxs install` and on the ask. The `linux` host runs none in a schedule. | host step | released |
| frame sync | The trigger pulse from the NXS Hub that starts every exposure on both heads of a pair, at one rate. | fsync, frame synchronisation, frame synchronization, hardware sync | released |
| pair | Two heads on one NXS Hub under frame sync, a leader and a follower, at one exposure and one gain. |  | released |
| follower | The head of a pair that takes the leader head's gain: the consumer of the value connection from the leader's `gain` to its `gain_in`. The executor's tick copies the gain on a host and on an NXS Module alike. | slave | all |
| sample | One reading of a Click's outputs, in SI units, with the NXS Pod's timestamp. |  | released |
| frame | One picture from a head, with its timestamp, exposure and gain. | camera image, camera images, raw image, raw images | all |

## 2. Verbs

A step uses one of these verbs, in the imperative. A step that acts on the rig runs one of the six actions, and its command names the action.

| Verb | Use for | Not |
|---|---|---|
| run | a command at a shell, or a program of a node | execute, invoke |
| write | a value, a line or a file, by hand or by a command | enter, type |
| read | a value or a line a command prints | retrieve, fetch |
| connect | a cable or a lead to its socket | hook up, attach, wire |
| seat | a board on its socket, pushed flat | mount, insert |
| plug | a connector into its port | insert |
| upload | a personality to an NXS Pod's store | flash |
| install | software or a file on the host | deploy |
| set | a parameter to a value | configure, adjust |
| compose | the declaration, as a generation | |
| describe | the rig, a node, a port or a type | |
| save | a declaration or a file | persist |
| reboot | the host | |
| wait | for a line, a LED state or a time | |
| check | a state, by reading it | verify, validate, confirm |
| open | a file, a page or a terminal | launch |
| edit | a file in place | modify |
| copy | a file or a line | duplicate |
| press | a key | hit |
| ask | the agent, in words | prompt, tell |

## 3. Names

A name is written as the product writes it, and it may open a sentence in lower case.

| Name | Kind |
|---|---|
| `nxs` | the host tool and its command |
| `nxsd` | the daemon |
| `nxs-camera` | the command that runs a port's camera nodes, the owners of its links' frames, on a host where `nxsd` does not run |
| `libnxs` | the runtime library |
| `libnxs-pod` | the runtime library of the NXS Device Interface's client |
| `libnxs-camera` | the runtime library of a port's camera blocks |
| `jetson` | the host type of an NVIDIA Jetson, its host package's word in a declaration and a wheel's name |
| `modalix` | the host type of a SiMa.ai Modalix, its host package's word in a declaration and a wheel's name |
| `linux` | the host type of a Linux host no other host package claims, its package's word in a declaration and a wheel's name |
| `pip` | Python's installer |
| `pipx` | the installer that gives `nxs` an environment of its own |
| `uv` | the installer the manual's quick start uses |
| `systemd` | the host's service manager |
| `udev` | the host's device manager |
| `apt` | the host's package manager |
| `ssh` | the remote shell |
| `yakut` | the Cyphal command-line tool |
| `ros2` | the ROS 2 command |

## 4. Technical terms

A technical term is one phrase, as the field names it, and passes the word rules whole.

| Term | Note |
|---|---|
| map | the one flat register map a device serves at each of its doors, with a 16-bit pointer and no selector. It carries the header with its region table, the cells of every row, the description window and the class regions (host interface §4) |
| region table | the table at `0x0080` of the header that names every other region a door serves by type, base and size (host interface §4.3) |
| staged set | the rows whose `STAGED` cells a host wrote since the last `COMMIT`, which the next `COMMIT` applies or discards (host interface §6.4) |
| NXS Pod door | the NXS Pod's first I²C address, 0x30, where the map serves every cell: the tool's and the daemon's door |
| NXS Device Interface | the one register model every NXS device serves at each of its doors: a header with a region table, a description read once, live cells and one commit engine. The released manual of that name states it |
| door | one I²C address at which a device serves the NXS Device Interface. An NXS Pod exposes an NXS Pod door and a camera door, an NXS Camera one door |
| camera door | the NXS Pod's second I²C address, 0x31, where the map serves the camera personality's cells and description, the capture stack's door to the device. The only door an NXS Camera serves. It reads `DOOR` 2, a driver door |
| driver door | a door one host kernel driver owns, which serves one personality's rows and description and reads `DOOR` 2. The camera door is the driver door of an NXS Pod and of an NXS Camera |
| class code | the value of `MODULE_KIND`, what a device is: `1` an NXS Pod, `3` an NXS Camera, `4` an NXS Module. A device states its ports in its own trailer, and a tool takes the class's ports where none is served |
| freshness window | the time `FRESH_MS` within which a host commits a row again while its personality's gate is open. When it runs out the device parks its GATE row |
| unread value | `ROW_UNREAD`, `0x80000000`, what a read-only row reads before its first reading |
| execution model | how an image's program runs, the header byte after the format minor: `LOOP`, `ENTRIES` or `SCHEDULE`. An NXS Pod stores and runs a `LOOP` or an `ENTRIES` image, and the owner of a bus runs a `SCHEDULE` image. An NXS Module that owns a bus keeps its `SCHEDULE` image in its store |
| probe strength | what a passed `probe()` of a personality proves, the header byte after the probe length: `presence` an acknowledge alone, `signature` datasheet reset values no other shipped personality's part shares, `id` a register that names the part. The device serves the probe's verdict in `PROBE` (host interface §4.1) |
| probe verdict | how the last `probe()` of a door's personality ended, served in `PROBE`: UNKNOWN, SILENT, MISMATCH, ANSWERS, CONSISTENT or IDENTIFIED. MISMATCH is a device of another part, and the last three are a pass by the probe strength (host interface §4.1) |
| edge enhancement | the ISP stage that sharpens edges |
| noise reduction | the ISP stage that filters noise |
| link's owner | the one process that holds a camera link's capture session and serves its frames to every consumer that attaches. It is the link's camera node. A link drawn into no `ros2` node has no owner, so one program reads it. A pipeline that needs the picture twice uses GStreamer's `tee`. It is not the owner of an NXS Hub's bus |
| starter | the process that starts a camera link's owner, `nxsd` or `nxs-camera`. The owner claims the link when it opens it, so one owner serves a link at a time |
| frames socket | a camera link's local sequenced-packet socket, `<state store>/frames/<port>-<link>`, through which a consumer attaches to the link's owner |
| attached session | a consumer's session on the frames a link's owner serves, from `nxs_frames_attach`. It opens no capture session of its own |
| seat | one attached consumer's place at a link's owner. A seat asks for each frame. A copy seat holds one at a time, and a device seat two |
| copy seat | a seat whose frames are sealed copies in shared memory, which `nxs_frame_copy` reads |
| device seat | a seat whose frames are the owner's device buffers, which `fd` and `nxs_frame_planes_of` hand on with no copy |
| lone consumer | a consumer that opens a link's capture session in its own process because no starter serves the link. It holds the link alone |
