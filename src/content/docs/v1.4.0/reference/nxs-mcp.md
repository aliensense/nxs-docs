---
title: NXS — MCP Tool Reference
sidebar:
  order: 7
slug: v1.4.0/reference/nxs-mcp
---

Applies to: NXS SDK 1.4.x · `nxs mcp` · the `mcp` extra · Model Context Protocol (stdio)

| Document set | |
|---|---|
| [NXS Device Interface](../nxs-device-interface/) | what a device serves at its doors, and how a host drives it |
| [Glossary](../nxs-glossary/) | one word for each thing |
| [Technical Specifications](../nxs-specifications/) | capability summary tables |
| [Device Reference](../nxs-device-reference/) | interfaces, performance and limits, shipped personalities, versioning |
| [Interface Description](../nxs-host-interface/) | transports, register map, commands, procedures |
| [Integration & Operation Manual](../nxs-integration-manual/) | design-in, host setup, workflows |
| [Click Personality Reference](../nxs-click-personalities/) | authoring personalities for unsupported sensors |
| [Cam Personality Reference](../nxs-cam-personalities/) | describing camera chains for the camera ports |
| **MCP Tool Reference** (this document) | operating and configuring through an AI agent |

## 1. Overview

`nxs mcp` serves the tool's actions to an AI agent as tools, one tool per action, with `generate`, `install` and `personality` beside them. The agent calls `describe`, `up` and `set`. Each tool runs the same command line an operator types. The agent gets the same words, the same refusals, the same laws.

The machine's declaration is `suite.yaml`. An engineer edits it, and the shipped JSON Schema flags shape errors in the editor. `generate` seeds a first one from what answers on the rig. `generate` with `freeze` writes the Clicks' running values into it.

The file is judged by the findings a bare `describe` prints under `declaration:`. `compose` realizes the file as a generation, and `nxsd` activates that generation at boot. A value the hardware cannot do is refused. The refusal names the lawful values. Nothing is clamped silently.

MCP operates the hardware and applies the declaration. `up` writes registers and brings each link up on its own, and a link that does not lock stays down. `run` runs a program of a node's block, such as an NXS Pod's upload, its firmware update or the NXS Hub's `reset`.

The agent must read before it acts. `describe` with a camera says what its sensor offers. `describe` without a target says whether the declaration is lawful and which declared nodes answer. `describe` with a port says what the hardware is doing now.

The server runs on the machine that owns the buses. An agent elsewhere reaches it over ssh.

```d2 title="The agent loop: the agent on a workstation reaches nxs mcp over ssh, and its tools read the rig, operate the hardware and apply the declaration under the laws"
# The agent loop of the MCP Tool Reference: the agent on a workstation, ssh,
# nxs mcp on the host that owns the buses, the tools by their hardware
# effect, the laws every write passes, and the rig they reach.

vars: {
  d2-config: {
    layout-engine: elk
    theme-id: 0
  }
}

direction: down

classes: {
  hw: {style: {fill: "#e3ecf7"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 14}}
  open: {style: {fill: "#d9efd9"; stroke: "#2f7d3a"; stroke-width: 2; font-size: 14}}
  data: {style: {fill: "#fff0c2"; stroke: "#b07a00"; stroke-width: 2; font-size: 14}}
  third: {style: {fill: "#ececec"; stroke: "#6b6b6b"; stroke-dash: 3; font-size: 14}}
  group: {style: {fill: "#fafafa"; stroke: "#999"; font-size: 18}}
}

workstation: "Workstation" {
  class: group
  agent: "The agent\nClaude Code or Claude Desktop\nreads before it acts" {class: third}
}

host: "Host that owns the buses" {
  class: group
  mcp: "nxs mcp\nthe nxs actions as tools, over stdio" {class: open}
  read: "Read the rig\ndescribe" {class: open}
  operate: "Operate the hardware\nup · down · run · set" {class: open}
  declare: "Apply the declaration\ngenerate · compose" {class: open}
  laws: "The laws\na refusal names the fact and the lawful values\nno register-level access · a live sibling keeps streaming\na kernel-owned NXS Hub is read-only · a timeout per tool" {class: data}
  suite: "suite.yaml\nthe declaration, edited by hand" {class: data}
  nxsd: "nxsd\nbrings the declared ports up" {class: open}
  boot: "/boot\nthe boot table" {class: data}
}

rig: "Rig" {
  class: group
  hub: "NXS Hub\nlinks A and B" {class: hw}
  pods: "NXS Pods\nheads and NXS Pods" {class: hw}
  hub <-> pods: "coax"
}

workstation.agent -> host.mcp: "ssh"
host.mcp -> host.read
host.mcp -> host.operate
host.mcp -> host.declare
host.read -> rig.hub: "reads registers"
host.operate -> host.laws: "judged by"
host.laws -> rig.hub: "parameters and programs"
host.declare -> host.suite: "generate seeds it"
host.declare -> host.boot: "compose"
host.declare -> rig.pods: "compose retunes the NXS Pods"
host.suite -> host.nxsd: "read at boot"
host.nxsd -> rig.hub: "brings the ports up"
```

## 2. Installation

On the Jetson (or any host with the buses):

```sh title="On your Jetson"
pipx inject aliensense-nxs 'mcp<3,>=2'
nxs mcp --doc-table
```

The second command prints the Tools table of §3 and exits. The table prints with or without the extra. Without the extra, `nxs mcp` itself says what it needs and exits.

Claude Code on a workstation, reaching the Jetson over ssh (key-based login, the Jetson user in the `i2c` and `video` groups). An ssh command runs no login profile, so name the user install's executable by its path, quoted so the Jetson expands `$HOME`, not the workstation:

```sh title="On your workstation"
claude mcp add nxs -- ssh <user>@<jetson> '$HOME/.local/bin/nxs' mcp
```

Claude Desktop, in its MCP configuration file:

```json
{
  "mcpServers": {
    "nxs": {"command": "ssh", "args": ["<user>@<jetson>", "$HOME/.local/bin/nxs", "mcp"]}
  }
}
```

An agent on the Jetson itself uses `"command": "nxs", "args": ["mcp"]`.

Smoke test from the client: list the tools. 9 names appear, in the order of §3. Then call `describe` with no target. It returns the `rig` document, whose `ok` is true where no finding stands and every root is up. Its `declaration` carries the file's path, its hash and `differs`, and `roots` holds each root by name. The buses are read and nothing is written.

## 3. Tools

| Tool | Purpose | Arguments | Hardware effect | Refuses when |
|---|---|---|---|---|
| `compose` | realize the declaration: compile, record a generation where anything changed, activate it | dry\_run?, rollback?, generation? | runs each owned port's schedules: the host's entries, the NXS Pods' firmware and images, the boot table. With dry\_run, none: it prints each step | the declaration is out of tune, a declared NXS Pod does not answer, or no generation is kept to roll back to. A node the host lacks is refused with its install line |
| `up` | bring a port or one link up | target? | writes the program, brings each link up on its own, counts two seconds of frames on every camera link | the laws refuse the mode or rate, the NXS Hub does not answer, no link comes up, or the links do not deliver the rate |
| `down` | park a port | target? | every head in standby, the CSI output gated, the consumers nxsd runs ended | a link named, or a port the kernel owns |
| `describe` | what the rig, a node, a port or a type is | target?, graph?, generations? | reads each block's status into its slice and an NXS Pod's parameters. It writes nothing | no node, port or type of that name |
| `run` | run a program of a node's block | node?, program, args? | the program's own: an upload lands a personality, firmware replaces the NXS Pod's build, recover runs a link's recovery, view opens windows or reads samples | the node offers no such program, or the program refuses its arguments |
| `set` | set parameters a run takes, under the laws | node, values | a row's commit on a camera door, a bare head's apply, the NXS Hub's frame sync or an NXS Pod's parameter. A sync or mode change brings the port up and counts two seconds of frames on every camera link | an unlawful value, with the lawful alternatives. A sync or mode whose rate the links do not deliver, with the previous one restored |
| `generate` | the rig as it answers: its roots, the nodes found, the Cyphal devices heard | dry\_run?, freeze?, draw? | goes through every camera port and bus. With dry\_run false it writes hardware.yaml, the report of what answered, and seeds suite.yaml when there is none. With freeze it writes the live tuning into suite.yaml. With draw it draws suite.yaml to its topics | no NXS Hub and no camera port, or hardware.yaml is not writable |
| `install` | install the release's nodes, ros2 and gstreamer among them, the host's kernel package and a personality from its files | nodes?, name?, files?, from\_path?, yes? | installs each node's wheel beside nxs and the assets under /opt/aliensense. With every node or a host node it installs the host's camera kernel package with apt. With every node or the ros2 node it installs ROS 2 where it is absent and builds the camera node in it. With every node or the gstreamer node it builds nxssrc against the host's GStreamer. With name and files it copies the personality into the personality store | a node the release does not carry, assets of another release, the license without yes, a finding in a personality's file, or sudo refused |
| `personality` | judge a personality | name, files | none on the rig: it compiles the files with no device | a finding in a file or a compile error |

Arguments marked `?` are optional. `target` and `node` name a node of the declaration, `host`, a camera port such as `cam1`, or one link of it, `cam1/A`. A port's name addresses its NXS Hub and the host's programs on it. A link addresses the camera on it, else the NXS Pod riding it. `describe` also takes a node type. Without a `target`, `describe` reads the rig, and `up` and `down` take every declared port.

`run` takes the `program` and its `args`, one word each, as `describe` of the node lists them. Without a `node`, an NXS Pod program runs on the one NXS Pod the camera buses answer with, declared or not, as `nxs run <program>` does. An NXS Pod offers `upload`, `firmware`, `identify`, `reboot`, `confirm`, `bootloader`, `view`, `calibrate`, `save`, `discard`, `commission` and `check`. The NXS Hub offers `recover` and the other programs its port's graph image names. The host offers `view`, which the Jetson and Modalix host packages refuse with an `nxssrc` pipeline line to complete, since they state no viewer sink. Where its package runs one, it also offers `install`, the camera kernel package for its OS release.

`set` takes `values`, each parameter by its name with its value in display form: `{"exposure": "4000us"}`. A camera takes `exposure`, `fps`, `gain_db`, `mode` and the rows its camera door serves. The NXS Hub, or its port by name, takes the frame sync as `sync_source`, `fsync` or `free`, and `sync_fps`. Without `sync_fps` the one the NXS Hub declares applies, else 30 fps, whatever `fps` the cameras declare. An NXS Pod takes its personality's parameters and its device's. `set` writes nothing to the declaration, so a value to keep goes into `suite.yaml`, then `compose`.

Under frame sync `exposure` is refused with the fact that sets it, the trigger's pulse. The refusal's alternative is to drop the key, and in free run the capture stack's loop sets the exposure.

On an NXS Pod's link and on an NXS Camera, a camera parameter is a row of the map ([Interface Description §4.5](../nxs-host-interface/)). `describe` of the camera lists those parameters, and `set` commits one by its name in its unit. A value past a range parameter's bounds commits at the bound, and the output names the value in effect and the one asked. On a head with no NXS Pod that is not an NXS Camera, `set` writes the sensor's registers. A parameter the camera does not have goes to the link's NXS Pod as its personality's parameter.

`install` takes `nodes`, each a release node by its name, `imx900`, or its type, and a personality's `name` and `files`. Without `nodes` and `files` it installs every node and the host's camera kernel package, as `nxs install` does. The `ros2` node is among them: ROS 2 where the host lacks it, and the camera node built in it. So is the `gstreamer` node: `nxssrc`, built against the host's GStreamer. A list of `nodes` without `ros2` installs no ROS 2, and one without `gstreamer` builds no `nxssrc`.

`from_path` names a downloaded assets tarball or the offline bundle's directory. `yes` accepts the assets' license, so the agent passes it only after the person has read the license and agreed. The root steps go through sudo, which runs them where it asks no password. Otherwise the call is refused with `<what> needs root, and no terminal can ask` and the one command that applies the step.

`compose` asks no question over MCP, since no terminal answers it. A declaration that names a node this host lacks is refused with the `nxs install <name>` line, and the agent calls `install` with that name in `nodes`.

`personality` takes a personality's `name` and its `files`, each file's name with its text, as the `nxs-generate-personality` skill writes them. It writes them into a directory of that name on the host, and `nxs personality check` compiles it with no device. `install` with the same `name` and `files` writes that directory and runs `nxs install <directory>`, which copies it into the personality store. That copy is a root step, refused as above where sudo would ask a password.

The server marks `describe` read-only, and `compose`, `up`, `run` and `install` destructive, so a client can ask before them. `compose` rewrites the boot table, `up` writes the port's registers, and `run` replaces an NXS Pod's firmware or power-dips the heads. `install` replaces node packages, and on a Modalix its kernel package puts a kernel into one of U-Boot's two boot directories.

A link with no camera on it addresses the NXS Pod riding it, declared or not. So an NXS Pod can be found and read before it is declared.

`describe` and `generate` return the same JSON the command line prints with `--json`. Every such document carries `nxs: "1.4"`, the release it belongs to, and the SDK's tests validate every surface against the shipped `surface` schema. With `graph`, `describe` returns the declaration drawn as D2 text, and with `freeze`, `generate` returns its text. The other tools return the action's text. An NXS Pod's `view` with `--json` among its `args` returns the samples document as that text.

`describe` returns one of five documents, each an object whose unknown keys a reader ignores:

| Document | `describe` of | Holds |
|---|---|---|
| `rig` | no target | `ok`, the `declaration` by its `path`, `sha256` and `differs`, `resident`, each root under `roots`, the `findings` |
| `root` | a root, such as `cam1` | the root's `owner`, `here`, `state` and `generation`, its `resources`, its `nodes` with each block's report, its `consumers`, the `findings` |
| `node` | a node, such as `nxs-pod-cam1-a` | the node's `type`, its `declared` parameters and the `programs` it offers, each with where it `runs` |
| `type` | a node type, such as `framos,imx900` | the type's `product`, `pins`, `ports`, `parameters` and `programs` |
| `generations` | `generations: true` | each kept `generation` with its `date`, its declaration's hash, `current` and each root's verdict |

A root's `state` reads `none`, `up`, `degraded`, `refused`, `reboot` or `parked`. A resource's `state` reads `up`, `down` or `parked`. Its `errors` counts the link's errors since `errors_since`, where that count is above 0.

A call whose action ends with a status other than 0 is a tool error, and its text is the action's output. Status 1 is a failure or a finding, 2 a refusal and 3 a change that takes effect at the next boot. Status 4 is a root step the action printed. The server has no terminal to ask a password, so the step's line and its one command come back in the error's text. A person runs that command at a terminal.

A refused call is a tool error too. Its text is the action's refusal: the fact on one line, then one line per lawful alternative. A JSON tool's refusal is the document `{"refused": {"fact": …, "alternatives": […]}}`, so a program reads the alternatives without parsing a sentence. The agent asks for one of them.

A finding in a `describe` document has the same parts. `where` is the node path it names, such as `nodes.nxs-hub-cam0.parameters.sync_source`, and `text` is the sentence the command line prints, beside `fact` and `alternatives`.

### 3.1 Schemas and refusals

Each format has one role. The declaration file is YAML, because a person edits it. Every tool result and every `--json` document is JSON. The contract between them is JSON Schema 2020-12. The shipped `suite` schema covers the file, and the `surface` schema the results. A declaration rendered as JSON loads and validates identically, so a writer may use either.

A declaration states its release as its first key, `nxs: "1.4"`, then its `nodes` by name and its `connections`, and no `api` line. A node is a `type` and its `parameters`, which name its block's parameters in their display form and its identity pins. A connection is keyed by the port that feeds, `<node>.<port>`, and lists the ports it feeds ([Integration & Operation Manual §5.1](../nxs-integration-manual/)). The topics are the connections drawn into the `ros2` node, and a connection not drawn gives no topic.

`nxs describe <type>` prints the parameters a node of a type offers and the values each takes. The shipped `suite` schema judges the file's shape alone. The loader judges each node's parameters and values and the connections' laws. A bare `describe` judges what spans nodes, such as two cameras on one port or the lanes against the NXS Hub's output.

Findings and refusals follow the shape of the Linux kernel's netlink extended ACK ([netlink introduction](https://docs.kernel.org/userspace-api/netlink/intro.html)). That ACK carries the message, the offset of the invalid attribute, and the policy for a rejected attribute: here `fact`, `where`, and `alternatives`.

## 4. Workflows

### 4.1 Declare first

Edit the declaration, validate it, apply it.

1. Call `describe` with `target: cam1/A`: the modes and the rates each runs at on the port.
2. Edit `suite.yaml` on the host: `fps: 25` under the camera node's `parameters`, a rate `describe` lists.
3. Call `describe` with no target. Its findings name the lawful alternatives, each under the node it concerns. After a `compose` has recorded a generation, a lawful edit leaves one finding until the next `compose`. It reads `declaration differs from generation N: nxs compose`.
4. Call `compose`: it compiles the declaration, records a generation and runs the schedules of each port whose image changed. It also runs the schedules of a port a hand-set `mode` or a one-link `up` moved off its declaration. Then it retunes or re-uploads every declared NXS Pod whose personality or parameters differ, and leaves a matching one alone.

A stream on an untouched port keeps running. A mode of another bit depth moves the port's boot table. `compose` then installs the port's overlay and ends with `cam0: reboot needed`, and the port runs the new declaration once the operator reboots. A changed rate moves no table, and the port's schedule runs it. A frame-sync rate is counted on the running port first, and one the links do not deliver is refused before the table.

A node's `parameters` name the parameters of its block. A value is the parameter's display form: a name such as `fsync`, or a number in its unit, `12` for a gain in dB.

### 4.2 Change live, then freeze

Change values on the hardware, verify, then write what works into the declaration.

1. Call `up` with `target: cam1`. The port comes up on both links, and the result ends `cam1: up, generation <N>`. Before that line, the bring-up counted two seconds of frames on each camera link.
2. Call `set` with `node: cam1/A` and `values: {"exposure": "8ms"}`, applied under the sensor's laws.
3. Call `describe` with `target: cam1`. Its `resources` carry each link's `state`, and its `nodes` each block's report. A locked link proves nothing, so the rate to trust is the count `up` passed in step 1.
4. Call `generate` with `freeze: true` and `dry_run: false`. The live parameters of the NXS Pods' Clicks become the declaration's. It keeps no camera's mode, rate, sync or exposure, so write those into `suite.yaml` by hand. In free run the capture stack's loop sets it, unless the NXS Hub node declares `exposure` with `gain`.

With `dry_run` left `true`, the freeze prints what it would write and writes nothing.

### 4.3 Verify delivery

`up`, `compose`, and a `set` that brings the port up count two seconds of frames on the links they change. Such a `set` is one of the NXS Hub's `sync_source` or `sync_fps`, or of a camera's `mode`. A `set` of a camera's `fps` brings no port up and counts no frame.

A rate the links do not deliver is a tool error that names the rate each link delivered. `up` and `compose` name each short link, `cam1/A: 30 fps asked, 28.4 delivered`, or say `cam1: verified 30.0 fps (A 30.0, B 30.0)` where every link delivers. The result of a port that delivers ends `cam1: up, generation <N>` after that line. The result of a `set` that brings the port up carries the count, `cam1: verified 30.0 fps (A 30.0, B 30.0)`.

### 4.4 Recover a link

Handle a coax, a flat cable or a camera head only without power. Take out every NXS Hub's supply, shut the host down and take out its supply ([Integration & Operation Manual §2.3](../nxs-integration-manual/#23-connecting-the-nxs-hub)). Afterwards the host's supply goes in first, and every NXS Hub's once the host has started. An agent says so whenever it asks a person to check one.

After a pulled cable or a head holding stale state a link does not lock. `up` runs once and brings the port up degraded, with that link down. `nxsd` runs the link's recovery when the link falls. A second fall inside 60 s with no other link up makes the NXS Hub's `reset` due. Have the cabling checked and call `up` again.

`run` with `node: cam1`, `program: recover` and `args: ["A"]` runs link A's recovery by hand. `run` with `program: reset` power-dips every head on the port and resets the NXS Hub, so a stream on the sibling link stops.

A link whose serializer does not lock leaves its port degraded, and the other link streams on. `describe` with the port carries the down link's `state` under `resources`. `nxsd` joins the link by itself once it locks again, so the agent has the cable checked and calls `describe` later. A camera node pinned `required: true` refuses the port instead ([Integration & Operation Manual §5.11](../nxs-integration-manual/)).

### 4.5 A new sensor

1. Call `describe` with `target: host`: each port's booted capture table. The capture stack cannot capture a sensor mode missing here.
2. Edit `suite.yaml` on the host: the camera node's `type` names the sensor, and its `mode` the mode.
3. Call `describe` with no target. A sensor nothing installed describes is a finding, and its alternatives name the `nxs-generate-personality` skill.
   When a node of the release offers the sensor, the first alternative is `nxs install <name>`. Call `install` with that name instead, and skip to step 7.
4. Write the sensor's personality with that skill, from its datasheet and the vendor's setting file.
5. Call `personality` with its `name` and `files`. The check compiles the image with no device.
6. Call `install` with the same `name` and `files`, which copies it into the store.
7. Call `compose` to realize the declaration. When the booted table lacks a declared mode, it generates the port's overlay. Its sources are the NXS Hub directory and the installed cam personalities. The overlay goes under the `aliensense_gen` boot label. The result ends with `cam1: reboot needed`, and nothing reboots. The operator reboots.
8. Call `up` with `target: cam1/A`: the link with the declared sensor. `up` stops with `cam1/A: reboot needed` when the booted table lacks the mode and has installed the overlays itself.
9. Call `describe` with `target: cam1`. It is the verdict, declared against actual.

### 4.6 Roll back

Every `compose` that changes something records a generation, and the last five are kept.

1. Call `describe` with `generations: true`: the kept generations, the current one marked.
2. Call `compose` with `rollback: true` and `dry_run: true`: the schedules of the generation before the current one. Pass `generation` for another kept one of the same release.
3. Call `compose` with `rollback: true`: the generation's schedules run again, with its firmware, its images and its overlays.
4. Call `describe` with no target. The declaration on disk stays as it was, and the finding reads `declaration differs from generation 7: nxs compose`.

Nothing rolls back by itself. A rollback whose schedules fail reports the refusal and leaves the generation it activated as the current one.

### 4.7 Discover the rig

Step 2 may send a person to a cable or a connector. First take out every NXS Hub's supply, shut the host down and take out its supply ([Integration & Operation Manual §2.3](../nxs-integration-manual/#23-connecting-the-nxs-hub)). Afterwards the host's supply goes in first, and every NXS Hub's once the host has started.

1. Call `generate` with `dry_run: true`, the default. It lists each root with its nodes under `roots`, and each node with whether it answered under `nodes`. The Cyphal devices heard follow under `devices`. It writes nothing.
2. Read `findings`. An NXS Hub the carrier defaults or the platform name that does not answer is a finding there. That NXS Hub stays out of `hardware.yaml`. With its power, its cable and its 50-pin connector checked, call `generate` again.
3. Call `generate` with `dry_run: false`. It writes `hardware.yaml` from the scan, a report that no action reads, and seeds `suite.yaml` when there is none. It names an NXS Pod on a bare bus running nothing by trying every personality installed with its source. `hardware`, `seeded` and `kept` in the result say what it wrote. `undeclared` lists the ports where an NXS Hub, head or NXS Pod answered and a kept declaration does not name. `mismatched` lists each head it named that a kept declaration types otherwise.
4. Call `describe` with no target: the declaration against what answered.

A declared NXS Hub that does not answer is a finding of `generate` in step 2 and of `describe`. It reads `<port>: the NXS Hub does not answer`, with what to check as its alternative. A type nothing installed describes is refused when the declaration loads, with `nxs install <name>`, `nxs describe <type>` and `nxs install <directory>` among the alternatives.

On a SiMa Modalix whose declaration leaves a camera connector free, `generate` answers `nxs host: no capture modes for <port>` and writes nothing. Without a declaration it answers the same. Copy a rig profile at the terminal in its place ([Integration & Operation Manual §5.1](../nxs-integration-manual/)).

## 5. Safety and limits

* **Refusals are results.** `set` with `values: {"fps": "500"}` on a camera answers `link A: 500 fps is outside 1920x1080 RAW10's 19.58–154.13 fps (the datasheet frame law's range with 1 camera on 2 CSI lanes, its floor set by host.cam0_frame_gap)` on a Jetson. It names the rates at the ends, `fps 154` and `fps 19.58`, as its alternatives. The agent asks for a rate inside the range. Retrying 500 gets the same answer. A `sync_fps` of the NXS Hub that the rig does not deliver is refused the same way, after `set` counts two seconds of frames (§4.3). The answer is `cam0: 60 fps asked, 58.1 delivered on A, 57.9 on B`, naming the whole rate at or under the lowest.
* **Register-level access does not exist.** No tool writes a named register. Every write goes through a declared parameter or a block's program.
* **Live siblings keep streaming.** A camera parameter of an NXS Pod or NXS Camera commits on its camera door and selects no window, so the other link keeps streaming. On a link with an open capture session, the kernel driver commits the parameter as its capture node's control. An NXS Pod's own parameter, such as a Click's rate, is no camera parameter: `set` writes it to the link's NXS Pod and parks nothing.
* **The NXS Hub's `reset` is destructive on purpose.** It power-dips every head on the port. `nxsd` runs it once when a link falls twice inside 60 s, and `run` runs it by hand.
* **An NXS Hub this host does not run is read-only.** With the host's parameter `<connector>_driver: kernel`, `up`, `down` and `set` refuse, and `describe` answers from directly readable registers. On a passive host, where an NXS Module owns the NXS Hub, they refuse the same way.
* **The declaration is optional.** A port and a link resolve from the declaration, else from the host's camera buses. So the live tools reach an undeclared port by its name. `compose` without a declaration sets up the host alone. On a host that boots no camera bus it installs the boot entry that starts them and ends `host: reboot needed`, else it names `nxs generate`.
* **`compose` writes `/boot`.** On a host that boots no camera bus it writes the camera kernel package's multiplexer overlay into one boot label (`aliensense_gen`). When the booted table lacks a declared mode, or its rows miss the declared rate and bit depth, the generated overlay goes in too. It copies that overlay into `/boot/camera-dtbos`, adds it to the same label and backs up `extlinux.conf`. The operator's own labels are untouched, and nothing reboots. On a SiMa Modalix it copies the bus and port overlays into both U-Boot boot directories and names them in `dtbos` with `fw_setenv`. A Modalix that boots no camera bus gets the bus overlay alone first.
* **Time.** `up` takes seconds to a minute. The server applies a timeout per tool and reports it as a refusal.

## 6. Troubleshooting

Where a row says to check a coax, a cable or a camera head, do it without power. Take out every NXS Hub's supply, shut the host down and take out its supply ([Integration & Operation Manual §2.3](../nxs-integration-manual/#23-connecting-the-nxs-hub)). Afterwards the host's supply goes in first, and every NXS Hub's once the host has started.

| Symptom | Cause | Action |
|---|---|---|
| `nxs mcp needs: pipx inject aliensense-nxs 'mcp<3,>=2'` | the `mcp` package is not installed | run the line the message names. In an environment pip made, it names `pip install 'aliensense-nxs[mcp]'` |
| `up` answers `<port>: reboot needed` | the booted capture table lacks the sensor mode, and `compose` regenerated and installed the overlay | reboot the Jetson, then call `up` again |
| `set` of `mode` answers `<port>/<link>: … boots on no row of this port's table (…)` | the mode is of another pixel format than the port's declaration runs, so its table carries no row for it | declare the mode on every camera node of the port (`nodes.<camera>.parameters.mode`) and call `compose`, or set a mode the answer names |
| `generate` answers `<where>: MISMATCH: declared …, answers as …` | another sensor sits behind the link | fix the camera node's `type` to the sensor that answers, then call `compose` |
| the client lists no tools, or `Connection closed` at initialize | the server did not start: ssh asked for a password, or the client launched ssh with a minimal environment that hides the key agent (`SSH_AUTH_SOCK`) | run the ssh command by hand. Use the dedicated key the deploy guide restricts to the server, named by `IdentityFile` in `~/.ssh/config`, or hand the agent through in the client's `env`. Claude Desktop passes no agent socket |
| `NXS Hub … does not answer` | deserializer unpowered, wrong bus, or a boot entry whose device tree is not this Jetson's | `generate` with `dry_run: true`. On a Jetson, `nxs compose --fdt <dtb>` at the terminal names its own device tree |
| `its up schedule failed at step <n> (nxs-hub-cam1 vlock)` after `up` | a head holding stale state | check the cabling, then `up` again. `run` of the NXS Hub's `reset` power-dips the heads (§4.4) |
| `run` of the host's `view` answers `nxs host run view cam1/A: no answer within 300 s` | the view returns only when its windows end. After 300 s the server ends the `nxs` process alone, and the windows stay on the host's display | agents read `describe` with the port, and the windows are for a person at the screen |
