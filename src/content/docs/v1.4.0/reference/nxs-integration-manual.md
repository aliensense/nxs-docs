---
title: NXS — Integration & Operation Manual
sidebar:
  order: 6
slug: v1.4.0/reference/nxs-integration-manual
---

Applies to: NXS v1.4 · product version 1.4.x · `nxs` tool 1.4.x

| Document set | |
|---|---|
| [Device Reference](../nxs-device-reference/) | interfaces, performance and limits, shipped personalities, versioning |
| [Interface Description](../nxs-host-interface/) | transports, register map, commands, procedures |
| **Integration & Operation Manual** (this document) | design-in, host setup, workflows |
| [Click Personality Reference](../nxs-click-personalities/) | authoring personalities for unsupported sensors |
| [Cam Personality Reference](../nxs-cam-personalities/) | describing camera chains for the camera ports |
| [MCP Tool Reference](../nxs-mcp/) | operating and configuring through an AI agent |
| [FAQ](https://aliensense.github.io/nxs-docs/hardware/faq/) | frequently asked questions |
| [NXS Device Interface](../nxs-device-interface/) | what a device serves at its doors, and how a host drives it |
| [Glossary](../nxs-glossary/) | one word for each thing |
| [Technical Specifications](../nxs-specifications/) | capability summary tables |

The NXS software is WireSolver. A rig is declared in one file, `suite.yaml`, as blocks and the connections between their ports, and `nxs compose` settles and compiles it. The [WireSolver guide](https://aliensense.github.io/nxs-docs/guides/wiresolver/) shows the model on four rigs, each one change from the one before.

## 1. Quick start

Install the host tool. `pipx` installs it for your user and changes no system Python. A freshly flashed image ships stale package lists, so refresh them first:

```sh
sudo apt update && sudo apt install -y pipx
pipx install --force --system-site-packages --pip-args=--upgrade 'aliensense-nxs[cyphal]'
```

Over an earlier install, by pipx or by `pip install --user`, the line puts the newest release in its place. `pipx` puts the commands in `~/.local/bin`, which your `PATH` takes at your next login. Log out and back in, then check the install:

```sh
nxs --version
```

The wheel is on PyPI as `aliensense-nxs`, the one package PyPI carries. The release's offline bundle carries a copy with its dependencies. It carries the DSDL the Cyphal transports compile against, so those transports need no environment.

The wheel carries no family and no node. The families ship as `aliensense-nxs-personality`, `aliensense-nxs-camera` and `aliensense-nxs-sensor`. Each host package, NXS Hub directory and personality ships in a node package of its own, `aliensense-nxs-<slug>`. So does the NXS Pod, `aliensense-nxs-pod`. The release's assets carry every family and node package, and `nxs install` installs them with the host's camera kernel package (§3.2):

```sh
nxs install
```

```
fetching https://github.com/aliensense/nxs/releases/download/vX.Y.Z/nxs-assets-X.Y.Z.tar.gz
NXS Assets License

Copyright 2026 Aliensense. All rights reserved except as granted below.
…
OR THEIR USE.

Accept the license? [y/N] y
installing <n> wheels
installed camera X.Y.Z
installed personality X.Y.Z
installed sensor X.Y.Z
installed as5047d X.Y.Z
installed fxos8700 X.Y.Z
…
installed zed-f9p X.Y.Z
installed the assets X.Y.Z under /opt/aliensense
fetching https://github.com/aliensense/nxs-jetson/releases/download/39.2.1+nxsX.Y.Z/nxs-jetson_39.2.1_arm64.deb
installed nxs-jetson 39.2.1+nxsX.Y.Z-4
fetching https://github.com/ros-infrastructure/ros-apt-source/releases/download/1.3.0/ros2-apt-source_1.3.0.noble_all.deb
installed ROS 2 jazzy
building nxs_ros2
installed ros2 X.Y.Z, nxs_ros2 for jazzy
building nxssrc
installed gstreamer X.Y.Z, nxssrc for GStreamer 1.24
nxsd.service: written and enabled, and nxsd restarted on this install
```

`nxs install` fetches the assets of the version of `nxs` itself and keeps them, so a second run fetches nothing. A fetch fails where the server sends nothing for 16 seconds.

The install says how many wheels it installs, `installing <n> wheels`, then one line for each node package in the tool's own environment. The family wheels come first. On a Jetson or a SiMa Modalix it then installs the camera kernel package for the host's OS release. Then comes the `ros2` node, ROS 2 where the host lacks it and the camera node built in it (§3.5). Then comes the `gstreamer` node, `nxssrc` (§3.6). Each node's build says `building <name>` as it starts, since a build can take minutes.

Over a node package of another build, the install stops `nxsd` before it replaces the package, with no line. `nxsd` starts each process from the tool's environment, so a running `nxsd` would start them on packages of two builds. `nxsd` stays stopped until the install's last step, so an install that stops early leaves it stopped. With no terminal to ask for root, the install stops on `nxsd-stop needs root, and no terminal can ask` and the one command that runs it.

Last, the install writes `/etc/systemd/system/nxsd.service`, enables it and restarts `nxsd` on it. The unit starts the tool's own `nxsd` as you, the user who runs `nxs install`, with no flag. With no terminal to ask for root, the install stops on `nxsd-unit needs root, and no terminal can ask` and the one command that writes it.

Every `nxs install` links the tool's other command, `nxsd`, in the directory of your `nxs`. That is the absolute `PATH` directory whose `nxs` is the tool's, else the directory of the `nxs` you run by path outside the tool's environment. The link prints one line, `linked nxsd in <directory>`, and a command already there prints none. A file of your own there stays, `nxsd: <path> is another file and stays: run <path>`. Where a link cannot land, the line names the command's path in the tool's environment, `nxsd: not linked in <directory> (<reason>): run <path>`.

With the tool's environment on your `PATH`, the install links nothing. Where neither of those two directories exists, one line names the directory that holds the commands, `nxs: no nxs of this tool's is on PATH, so its commands are linked nowhere: run them from <directory>`.

The install leaves exactly the release's node packages of the kinds it installs. A node package that came from a wheel file and that the release does not carry leaves the environment, `uninstalled <slug> <version>`. One you installed from a directory of your own stays. A node package whose distribution records no wheel it came from stops the install. The refusal names the command that uninstalls it, and the install installs or uninstalls nothing.

`nxs install` links the commands of the wheels it installs beside `nxs`, `nxs-camera` in this release. `pipx uninstall aliensense-nxs` leaves that link, so run `rm ~/.local/bin/nxs-camera` before it.

`nxs install <node>` installs one node, by its name or its type, with the packages it requires. A list of nodes without `ros2` installs no ROS 2. A list that names `ros2` or `gstreamer` takes that node's package from the release where it is not installed. `--from` takes a downloaded assets tarball or the offline bundle's directory, and `--yes` accepts the license. After an upgrade of `nxs`, run it again to bring each node to its version. Then run `nxs compose`, which composes each port's graph image over the new release's images.

`nxs install <family>` names a family, `personality`, `camera` or `sensor`. It installs that family's wheel from the release with the families it builds on, as `installed camera X.Y.Z` and `installed personality X.Y.Z`.

`nxs install` also lays tab completion for every `nxs` command, flag and argument choice into `/etc/bash_completion.d/nxs`, with no line.

`nxs install` names the host's camera buses (§3.2). `nxs compose` starts them, and a stock JetPack then reboots once.

A rig then takes the rig profile of its guide from `/opt/aliensense/profiles/` (§3.2). Copy it to `/etc/aliensense/suite.yaml`, adapt it and run `nxs compose` again. It asks before it installs a node the declaration names that the host lacks, and `--yes` answers for a script (§5.2).

Every command in this manual takes the transport flags below. Set them once per shell as `$NXS` (§4).

| Transport | Flags | Host setup |
|---|---|---|
| I²C | `-t i2c -b /dev/i2c-cam1`. The bus may be left out when `$NXS_BUS` is set or the declaration names one i2c NXS Pod. It may also be left out when a single NXS Pod answers on a camera host's buses. | §3.2 |
| Cyphal/serial | `-t cyphal-serial -p /dev/ttyUSB0 --remote-node-id 125` | §3.1 |
| Cyphal/CAN-FD | `-t cyphal-can -p can0 --remote-node-id 125` | §3.3 |

## 2. Hardware design-in

### 2.1 Carrier essentials

* Supply and I/O are 3.3 V. The firmware switches the mikroBUS 3V3 sensor rail. It power-cycles the sensors at every boot and pulses the mikroBUS reset at every probe attempt. Do not feed sensor circuits from another rail.
* The loaded personality drives the sensor reset (mikroBUS RST) with its own polarity. Leave it unconnected for a sensor without reset, and never strap it to a fixed level. Do not tie RST to CS on the carrier either. The bootloader reads that pair as a recovery request at every reset (§4.5).
* CAN-FD needs an external transceiver on the carrier, rated for the 4 Mbps data phase. Terminate the bus per CAN practice, 120 Ω at both bus ends. A v2 NXS Pod carries an on-board split termination that is **off by default**. Set `can-term=on` (§4.3) on the two bus-end NXS Pods, or terminate externally. A v1.0 NXS Pod always needs external termination.
* The host UART carries the host link in normal operation, and the update protocol during firmware update and recovery. Reserve it for that and do not share it with other carrier functions. Console and log output does not share the port, in the bootloader as much as in the application.
* The socket contract is in [Device Reference §2.2](../nxs-device-reference/). It covers the pin functions, the one-active-personality rule and the pull-up requirement above 400 kHz on the sensor I²C bus. Pinout and electrical limits are in the NXS product datasheet.

### 2.2 Transport choice

| Transport | Use when | Full node surface? |
|---|---|---|
| I²C (target `0x30`) | The host is an autopilot/MCU polling a register map | the full management surface: personalities, parameters, store, commissioning, firmware update and identify. Samples by polling, no pub/sub |
| Cyphal/serial (UART 460800) | Point-to-point host link, evaluation, Linux hosts | yes: registers, services, subjects, DFU |
| Cyphal/CAN-FD | Vehicle bus, multiple nodes, longer runs | yes: registers, services, subjects, DFU |

All three expose the same personality, parameter, store and update procedures. The [Interface Description](../nxs-host-interface/) defines each surface normatively.

### 2.3 Connecting the NXS Hub

Make and break every connection of the NXS Hub and the host cold. Remove every power supply entirely, the NXS Hub's and the host's, before you handle the flat cable, a board-to-board connector or a coax. A supply that is plugged in but switched off does not count as removed. Ground-potential differences and stored charge through a connected supply can destroy the host's CSI-2 inputs.

A Click on an NXS Pod's socket is the exception. It may be pushed in while the NXS Pod has power. To change it for another one, unplugging the NXS Hub's power is enough, and the host may stay on.

Every other connection is made in this order:

1. Park a running rig with `nxs down`.
2. Remove the power supply of every NXS Hub on the host.
3. Shut the host down.
4. Remove the host's power supply.
5. Make the connections.
6. Power up the host.
7. Power up every NXS Hub once the host has started.

To switch off, run `nxs down`, power down every NXS Hub, and power down the host last. Never leave a powered NXS Hub on an unpowered host, whose inputs it would drive. A restart with `sudo reboot` is safe with the NXS Hub powered. Only switching the host off needs every NXS Hub off first.

The NXS Hub's CSI output takes a same-side flat cable alone (Type A, also sold as Type 1 or Type BD). An opposite-side cable short-circuits the port and the host the moment power is applied. The [NXS Hub datasheet](https://aliensense.github.io/nxs-docs/hub/datasheet/) holds both rules, in §5.1 and §6.2.

## 3. Host platform setup

### 3.1 Linux serial

```sh
ls /dev/ttyUSB*
sudo usermod -aG dialout "$USER"
```

The listing identifies the adapter. The group change is once per host, effective after re-login.

### 3.2 Linux I²C (embedded hosts such as Jetson)

```sh
ls /dev/i2c-*
sudo usermod -aG i2c "$USER"
nxs compose
```

The group change is once per host, effective after re-login. The `i2c` group opens the I²C buses. The host's files give the camera-connector buses and `/dev/nxs-door` to the operator who runs `nxs`, mode 0600. Every commit at an NXS Pod runs through `/dev/nxs-door`. The NXS Pod answers at `0x30`. `nxs install` writes the host's files through the host package's `install` program, which `nxs host run install` runs alone (§1):

* udev rules that give every camera-connector bus a stable name (`/dev/i2c-cam0`, `/dev/i2c-cam1`)
* the udev rule that gives the kernel door driver's `/dev/nxs-door` to the operator, mode 0600
* the file that quiets the crash reporter about the capture daemon
* the logind drop-in that keeps the operator's shared memory past their last logout, read at the next boot. The camera nodes' images travel in it. An install that lays or changes it prints the drop-in's path with `sudo reboot`, then `REBOOT NEEDED`. So does every install after it until the next boot

`nxs install` writes the `nxsd` service, `/etc/systemd/system/nxsd.service`, as its own last step (§1). `nxs host run install` does not write it.

`nxs compose` refuses a port whose bus does not open for the operator, with `nxs install` under the line. It makes the declaration's directory `/etc/aliensense`, which the `i2c` group writes (§5), and prints `declaration directory /etc/aliensense`.

The tool's state lies in the operator's `~/.local/state/nxs`, which `$XDG_STATE_HOME` moves, or in one store the host's users share. No command of the tool makes the shared store. Make it before the first `nxs compose`:

```sh
sudo install -d -m 2775 -o root -g i2c /var/lib/aliensense /var/lib/aliensense/cam
```

The shared store stands where `/var/lib/aliensense/cam` is a directory. `/var/lib/aliensense` alone, made for other files, changes nothing. A folder `/var/lib/aliensense` that another program made becomes root's and the `i2c` group's, so that program's user joins the group to write there again. A shared store made later starts empty: stop `nxsd` first, then start it and run `nxs compose`.

Leave the folder `/var/lib/aliensense/cam` where it is. Once it is removed, the tool reads the store in your home, whose generations may be older. Each command then says so, with the date of both generations and the ways out (§6.1). Where your home holds no generation, `nxs compose` says nothing and records one there. The commands after it say so.

A member of the `i2c` group reads and writes the store's records and bus locks, and attaches to a link's frames socket. A store directory `libnxs` makes is mode 2770 in the store's group. A store directory the `nxs` tool makes takes the user's umask, so under umask 022 the group cannot write it. The store's claims are the operator's alone, under its `run/` directory, which the operator's `nxs` commands make. Each claim is a file of mode 0600. So a pipeline that opens a link itself runs as the user who runs `nxs` (§4.11).

The host is the declaration's `host` node, its type the host package `jetson`. Its camera connectors are its connectors `cam0` and `cam1` (§5.1). The members of `cam0` are its CSI input `cam0.csi`, its I²C bus `cam0.i2c` and its reset line `cam0.reset`.

On a Jetson that boots no camera bus, as a stock JetPack image does, it also installs the camera kernel package's I²C multiplexer overlay. The overlay goes under the generated boot label `aliensense_gen`, with or without a declaration. The run prints `host: camera bus mux installed under aliensense_gen (FDT …)`, then `host: reboot needed`, and exits 3. A second run before the reboot prints `host: /boot/extlinux/extlinux.conf waits for the next boot` and the same last line. The camera-connector buses and their names exist from that reboot on.

A declared camera later adds its port's camera table to the same label and asks for one more reboot. NXS Pods without a camera need none.

The generated entry's kernel command line ends with `aliensense_label=aliensense_gen`, which tells `compose` that its entry booted. When it has booted and no camera bus came up, `compose` stops with `host: the boot entry aliensense_gen booted without its overlays`. It prints what `fdtoverlay` says of the multiplexer overlay on the entry's device tree, where that tool is installed. Then it names `nxs compose --fdt <dtb>` instead of asking for the same reboot again. `--fdt` naming another device tree rewrites the entry.

It asks for your password in a terminal, once per root step. Without a terminal the step runs where sudo asks no password. Otherwise it prints the one `sudo` command, and the run ends 4. Run it as yourself, never under `sudo`.

```d2 title="A fresh host to a running camera port, with its two reboots"
# A fresh host to a running camera port, with its two reboots (Integration
# & Operation Manual §3.2 and §5.11). Three stages, each running down.

vars: {
  d2-config: {
    layout-engine: elk
    theme-id: 0
  }
}

grid-columns: 3
grid-gap: 40

classes: {
  hw: {style: {fill: "#e3ecf7"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 14}}
  open: {style: {fill: "#d9efd9"; stroke: "#2f7d3a"; stroke-width: 2; font-size: 14}}
  data: {style: {fill: "#fff0c2"; stroke: "#b07a00"; stroke-width: 2; font-size: 14}}
  third: {style: {fill: "#ececec"; stroke: "#6b6b6b"; stroke-dash: 3; font-size: 14}}
  step: {style: {fill: "#ffffff"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 14; border-radius: 6}}
  result: {style: {fill: "#d9efd9"; stroke: "#2f7d3a"; stroke-width: 3; font-size: 15; bold: true}}
  exit: {style: {fill: "#f8d7d7"; stroke: "#a13a3a"; stroke-width: 2; font-size: 14; border-radius: 6}}
  group: {style: {fill: "#fafafa"; stroke: "#999"; font-size: 18}}
}

install: "1. Install" {
  class: group
  direction: down
  tool: "the nxs tool\nthe i2c group" {class: step}
  nodes: "nxs install\nthe nodes and the assets\nthe camera kernel package" {class: step}
  hotfix: "NVIDIA's camera hotfix\non a Jetson" {class: third}
  tool -> nodes -> hotfix
}

buses: "2. Start the camera buses" {
  class: group
  direction: down
  compose1: "nxs compose\nthe host's files, the camera bus mux\nunder the boot label aliensense_gen" {class: step}
  reboot1: "host: reboot needed\nexit 3, reboot once" {class: exit}
  up: "the camera buses exist\n/dev/i2c-cam0, /dev/i2c-cam1" {class: hw}
  compose1 -> reboot1 -> up
}

declare: "3. Declare and realize" {
  class: group
  direction: down
  generate: "nxs generate\nsuite.yaml" {class: data}
  compose2: "nxs compose\nthe NXS Pod's personality\nthe port's boot table" {class: step}
  reboot2: "<port>: reboot needed\nexit 3, reboot once more" {class: exit}
  daemon: "nxsd brings every declared port up\non a Jetson it builds the capture stack's\nconfiguration first" {class: step}
  done: "nxs describe cam0\nexit 0, every declared link up" {class: result}
  generate -> compose2 -> reboot2 -> daemon -> done
}
```

A camera port needs two more things before it comes up: the release's node packages and the camera kernel package for the booted release. `nxs install` installs both (§1). It fetches the release's assets for the tool's own version, or takes a downloaded `nxs-assets-<version>.tar.gz` or the bundle's directory with `--from`. After the license is accepted once, it installs the node packages the tarball carries into the tool's environment. It lands the rest under `/opt/aliensense`, owned by root whatever machine packed it. Where the store holds an image or law family with other files than the tarball's, or files it cannot read, it prints `replaced in the store: <names>` first.

A personality source you installed whose facts this release does not read stays where it is. It gets one line, `<entry>: its facts do not read; nxs personality check <entry> names why, nxs install ./<name> replaces it`. A source an earlier tool wrote with `meta.kind: unit` is one.

The camera kernel package is the host package's `install` program, which `nxs host run install` runs alone. The host package names the package's repository in its `host.yaml`, under `system_package`. The program takes `nxs-jetson_<l4t>_arm64.deb` from the bundle's directory, else from the release page `<l4t>+nxsX.Y.Z` of `aliensense/nxs-jetson`. That page is named after the tool's own version, and it never changes. It checks with `dpkg-deb` that the package's version is `<l4t>+nxsX.Y.Z`, the tool's release, with an optional Debian revision `-<n>`. It installs the file with `apt-get`, and a conffile that your host holds already stays as it is.

With no file at hand the program fetches the page's file, also over a package of the tool's release. So a rebuild that a candidate's page serves reaches a host that installed an earlier candidate's build. The program keeps the file under the page's name, so the next run fetches nothing. It keeps a bundle's file there too where the bundle's assets carry the tool's own version, candidate number and all. A file from any other directory installs as given, and no copy is kept. A copy an earlier release kept gives way only to a kept copy of the tool's page.

The revision numbers the builds of one release, and the program orders two builds as dpkg does. A version without a revision comes before `-1`. Over a package installed at the tool's release, a newer file at hand installs. The program first prints `nxs-jetson 39.2.1+nxsX.Y.Z-1 is installed, and nxs-jetson_39.2.1_arm64.deb carries the newer 39.2.1+nxsX.Y.Z-2`. Where the page serves an older build, the newer installed one stays, and the program prints its line, `nxs-jetson 39.2.1+nxsX.Y.Z-2 is installed`. An older file in the bundle's directory is refused, and the installed package stays.

A package installed at the same build stays as it is, and the program says so in one line. With the bundle's file or the kept download at hand, the line reads `nxs-jetson 39.2.1+nxsX.Y.Z-1 is installed with the files nxs-jetson_39.2.1_arm64.deb carries`. A package whose installed files differ from those the file carries is installed again.

Where the page is not reached, a package installed at the tool's release stays. The program prints `nxs-jetson: the release page 39.2.1+nxsX.Y.Z is not reached: <error>`, then the line of the installed package. Over a package of another release, or none, the install stops on `nxs-jetson_39.2.1_arm64.deb does not fetch: <error>`.

The program then compares each module the package ships with the build the kernel holds loaded, by ELF build id. Where one differs it prints `nxs-jetson: the running kernel holds another build of nxs_csi2_core than the installed files`, with `sudo reboot` under it. A module the kernel has not loaded needs no reboot, and a run that installs nothing can still print the line.

The program compares dpkg's MD5 record, and the installed file itself where dpkg recorded none. A conffile is yours and is not compared. An installed file your user cannot read decides nothing.

On a SiMa Modalix the camera kernel package is `nxs-modalix_<release>_arm64.deb` for SiMa's release. It also puts SiMa's kernel, rebuilt with five fixes of the camera receiver path, into the second of U-Boot's two boot directories. `nxs install` then prints the host's line `6.18.3-modalix runs SiMa's build …` with `sudo reboot` under it, before the `ros2` node's lines.

On the Modalix `compose` copies the bus and port overlays into both boot directories and names them in U-Boot's `dtbos` with `fw_setenv`. The run then ends `cam0: reboot needed`, exit 3, and a run before the reboot ends the same way. A port the declaration does not declare loses its overlay from `dtbos`, `cam0: dropped nxs-cam1.dtbo from U-Boot's dtbos: port cam1 is not declared`, and the run exits 3. The file stays in the boot directories. `nxs install` installs the package (§1).

A Modalix that boots no camera bus gets the bus overlay alone first, with or without a declaration. That run prints `host: nxs-cam-buses.dtbo into /boot/boot-0 and /boot/boot-1` and ends `host: reboot needed`, exit 3.

The assets carry every node package of the release and the NXS Pod firmware. The packages hold the sealed cam personalities the NXS Pods run and the NXS Hub's image the host runs. The assets carry the model assets a module personality names too. Assets of another release are refused by name.

The assets also carry the rig profiles under `/opt/aliensense/profiles/`, one declaration for the rig of each guide. A profile's header names the hardware to connect and the guide that runs it. The install types each profile's host node as the host it installs on, `jetson` or `modalix`. A profile copied to `/etc/aliensense/suite.yaml` is therefore a declaration that runs on that host as it is. The NXS Hub directory ships in the NXS Hub's package, `aliensense-nxs-max96792a`: the deserializer's and serializer's facts files, the hooks and the carrier defaults.

The supported host is the NVIDIA Jetson Orin Nano Developer Kit, the p3768 carrier, on Jetson Linux 39.2.1, which is JetPack 7.2.1. The frame library is built against that release's headers, and `nxs install` and `nxs host run install` lay it. Other carriers and releases are available on request. A camera port also needs NVIDIA's camera hotfix. The tool runs the capture stack's configuration mode to build a port's tuning, and a stock image refuses that mode. Install the hotfix once after the flash, before the first `nxs compose`:

```sh
curl -fsSLO https://developer.download.nvidia.com/embedded/L4T/r39_Release_v2.1/Jetson_customer_iq_migration_tools_r39.2.1_JP_7.2.1_GA.zip
echo "cc3ac3cebd833f3aac161d929b5f6aa13fa5726e30165ea46e2f3cd22775946a  Jetson_customer_iq_migration_tools_r39.2.1_JP_7.2.1_GA.zip" | sha256sum -c
unzip -q Jetson_customer_iq_migration_tools_r39.2.1_JP_7.2.1_GA.zip
dpkg -V nvidia-l4t-camera | grep -q libnvscf.so || sudo cp -a /usr/lib/aarch64-linux-gnu/nvidia/libnvscf.so /var/backups/libnvscf.so.stock
sudo tar -xjf Jetson_customer_iq_migration_tools/camera_hotfix/camera_hotfix.tbz2 -C / --no-same-owner --no-overwrite-dir
sudo ldconfig
sudo systemctl restart nvargus-daemon
```

The `sha256sum` line prints `OK` for a whole download. The `dpkg` line keeps a copy of the stock camera library, and makes none where a hotfix is in place already. Check that the three files the build needs are in place:

```sh
ls /usr/sbin/nvcfg2nito /usr/lib/aarch64-linux-gnu/nvidia/libnvm_cam_tuning_l4t_cfg2nito.so /var/nvidia/nvcam/settings/template.nito
```

`ls` names each file it does not find. One absent file is enough to stop every camera port.

Then hold NVIDIA's packages at their release. NVIDIA's package source offers Jetson Linux 39.2.2 to a Jetson on 39.2.1, and an ordinary `sudo apt upgrade` installs it. This release serves 39.2.1 alone, since its camera drivers are built for that kernel. `nxs install` refuses another release:

```sh
sudo apt-mark hold $(dpkg-query -W -f='${db:Status-Abbrev} ${Package}\n' 'nvidia-l4t-*' | awk '$1=="ii"{print $2}')
```

Each package prints a line such as `nvidia-l4t-core set on hold.` An upgrade then leaves them as they are, and `nxs install` runs as before. The line holds the packages that are installed at that moment, so run it again after you install another one of NVIDIA's. For a later Jetson Linux that a release of `nxs` serves, let the packages go first:

```sh
sudo apt-mark unhold $(apt-mark showhold | grep '^nvidia-l4t-')
```

### 3.3 Linux CAN-FD

The default NXS Pod profile is CAN FD, 1 Mbps arbitration and 4 Mbps data:

```sh
sudo ip link set can0 up type can \
    bitrate 1000000 sample-point 0.875 sjw 4 \
    dbitrate 4000000 dsample-point 0.75 dsjw 4 fd on
ip -details link show can0
```

The second command verifies FD mode, both bitrates, the sample points, and both jump widths.

For an NXS Pod commissioned onto a Classic profile, bring the interface up without FD at the NXS Pod's nominal rate, here 1 Mbps. Drive nxs with `--mtu 8`:

```sh
sudo ip link set can0 up type can bitrate 1000000 sample-point 0.875 sjw 4 fd off
nxs -t cyphal-can -p can0 --mtu 8 describe
```

Name the jump widths explicitly as well. Linux defaults both the nominal `sjw` and the data-phase `dsjw` to 1 time quantum. That is too little margin at these bit timings for a receiver to track another node's clock. The symptom is one-directional, in that the interface receives normally while its own transmissions go unacknowledged and the controller sits at `ERROR-PASSIVE`. A value of 4 is sufficient for `sjw` on both profiles and for `dsjw` on an FD profile.

A Classic profile has no data phase and takes `sjw` alone. An FD interface left at the default `dsjw` fails this way even with `sjw` set, and only while it carries bit-rate-switched frames. Classic traffic on the same interface passes.

`$NXS run commission --show` prints the NXS Pod's persisted profile on its `can-bitrate` line (Interface Description §8.2.7). The explicit `fd off` matters: Linux keeps CAN control-mode flags across reconfigurations. An interface brought up with `fd on` before stays in FD mode unless the flag is named. The host interface must match the NXS Pod's *active* profile exactly, bitrates and sample points (0.875 / 0.750). A mismatch shows as error frames under load, and FD and Classic nodes cannot share a segment.

Classic profiles carry control, telemetry and decimated streams. Full-rate raw capture needs an FD profile (Device Reference §3).

### 3.4 Stock Cyphal tooling

Stock OpenCyphal tools read their DSDL and their node-ID from the environment. The wheel carries the DSDL. Export the three variables that point `yakut` at it:

```sh
uv tool install yakut
export CYPHAL_PATH=$("$(head -1 "$(command -v nxs)" | cut -c3-)" -c 'import nxs, os; print(os.path.join(os.path.dirname(nxs.__file__), "dsdl"))')
export CYPHAL_ALLOW_UNREGULATED_FIXED_PORT_ID=1
export UAVCAN__NODE__ID=127
yakut monitor
```

`CYPHAL_PATH` names the namespace roots to compile. The allow-unregulated flag admits the vendor service's fixed port-ID. `UAVCAN__NODE__ID` is the host's own node-ID on the bus, any free ID, 127 by convention. Node 125 appears with a heartbeat.

### 3.5 ROS 2 host environment

The ROS 2 bridge (§5.10) and the camera nodes need a ROS 2 environment on the host. It is the release's `ros2` node, which `nxs install` installs with every node, or alone as `nxs install ros2`. Ubuntu 22.04 takes Humble and Ubuntu 24.04 takes Jazzy.

The nxs wheel is a platform wheel for the host's architecture: `manylinux_2_35_aarch64` on Jetson, `manylinux_2_35_x86_64` on a workstation. It installs on any distribution with glibc 2.35 or newer. Any other host, macOS among them, takes the pure wheel, `py3-none-any`. It carries the compiler and `nxs personality check`, and no runtime library, so no action on it reaches an NXS Pod.

On a Jetson the node installs ROS 2 where `/opt/ros/<distro>/setup.bash` is absent. It installs the ROS project's apt source package, `ros2-apt-source`, for the release's Ubuntu codename, then `ros-<distro>-ros-base`. A SiMa Modalix takes SiMa's package, `sima-cli install tools/ros2`, which installs Jazzy under `/usr/local/ros2`. A ROS 2 your shell sourced is the one the node builds in.

The node then installs the camera node's build packages its build does not find. Those are `g++`, colcon, `ros-<distro>-image-transport` and GStreamer's development files. The build looks for each on `PATH`, on the ament path and through `pkg-config`. So a ROS 2 built from source installs no package through apt for what it carries, and neither does a host without apt. The Foxglove packages, `ros-<distro>-foxglove-msgs` and `ros-<distro>-foxglove-bridge`, install in an apt step of their own. Where no apt source offers them, the node builds without them and says so.

On a generic Linux host the node installs no ROS 2. Source the distribution you installed, and the node installs the build packages and builds in it. From a shell that sourced none, `nxs install` with no node named says `ros2: not installed, since <reason>` in one line with the command to run. It goes on to the `gstreamer` node and ends 0.

The node then builds the `nxs_ros2` package (§5.10) under `~/.local/share/nxs/ros2/<distro>`, and records the ROS 2 environment it built in. `nxs install` says so in one line, `installed ros2 X.Y.Z, nxs_ros2 for jazzy`. Where the host's ROS 2 lacks the Foxglove packages, a second line names them, `ros2: the camera node is built without foxglove_msgs, foxglove_bridge: no image_raw/h264 topic and no Foxglove launch on this host`.

Each process the `ros2` node runs takes the ROS 2 environment the node's install recorded. Its start applies the record, and its row of the generation names only the record's path, as `nxs compose` finds it. The record holds the distribution's paths and the middleware's settings the installing shell set, such as `ROS_DOMAIN_ID`. `nxsd`'s unit names no environment of its own, so a host without ROS 2 has a unit that names none. `nxs install` writes the unit as its last step, and `nxsd` runs as the operator who ran the install, never as root. So the camera nodes and the bridges run as the operator.

On a SiMa Modalix the camera nodes send an image to a reader's address on the board's own network alone. So a reader on another network connects through a bridge on the board's network.

A host for a consumer of libnxs of your own, `nxssrc` (§4.11) or a program of yours, names its nodes without `ros2`, as in `nxs install jetson imx900 max96792a`. It installs no ROS 2 and no camera node, and its declaration draws no `ros2` node. The frames are then your program's, through `nxs::cam::Frames` (§5.10).

A camera node whose build is gone does not start, and the `nxsd` journal names its program. `nxs install ros2` builds the node again, with what the host's ROS 2 carries then. So does `nxs ros2 --package` after the tool changes (§5.10).

`nxsd` runs a bridge for each NXS Pod that a camera port reaches and whose `samples` the declaration draws into `ros2.records` (§5.1, §5.10). A rig of camera NXS Pods with no Click draws none and runs none. A bridge serves an NXS Pod whose personality runs, by the runner state it reads from the NXS Pod. A runner that still probes, or is between a stop and a run, is read again for up to 6 s. So is one whose probe passed and that has sent no sample yet, as a Click at 1 Hz for up to a second.

A bridge of an NXS Pod whose Click fails its probe ends with the Click's fact. One that runs no personality ends with `runs no personality`, and one that does not answer ends too. `nxsd` starts it once more at once. After its second end before it served, the bridge waits until the NXS Pod's link comes up again. `sudo systemctl restart nxsd` starts it again too.

* `rclpy` ships with the distribution, so an isolated `uv tool` environment on another interpreter cannot see it. `nxs ros2 --plan` alone needs no ROS.
* The visualization launch (`viz:=true`, §5.10) uses `rviz2` with the `imu_tools` Imu display and PlotJuggler. Install those packages for the distro to use it.

### 3.6 GStreamer host environment

The `gstreamer` node is the GStreamer source element `nxssrc` (§4.11). `nxs install` builds it with every node, after the `ros2` node, or alone as `nxs install gstreamer`. The build runs CMake against the host's GStreamer development files and the `libnxs` the tool loads. The node names the packages the build needs, and on a host with apt the install puts the missing ones in place. Those are `cmake`, `g++`, `pkg-config`, `libgstreamer1.0-dev` and `libgstreamer-plugins-base1.0-dev`.

```sh
nxs install gstreamer
```

The install prints `installed gstreamer X.Y.Z, nxssrc for GStreamer 1.24`. It writes `libgstnxs.so` into your own GStreamer plugin directory, `~/.local/share/gstreamer-1.0/plugins`. GStreamer reads that directory for every pipeline you run, with no variable to set. The same install again, for the same tool, `libnxs` and GStreamer, builds nothing. The install's line names the GStreamer series the element is built for, `1.22` on a SiMa Modalix.

A list of nodes without `gstreamer` builds no `nxssrc`. A host whose package names no frame library has no frames to hand on, and refuses `nxs install gstreamer`.

### 3.7 Update from an earlier release

A host, its declaration and its NXS Pods of release 1.0, 1.1 or 1.2 update to this release in ten steps. A declaration of release 1.3 is read as it is, so on a host of that release skip steps 1 and 4 to 6. A Jetson needs JetPack 7.2.1 for this release. One on JetPack 6.2.1 is flashed first and set up as a new host.

Before step 1, and before a flash, read each NXS Pod with the earlier release. The update keeps an NXS Pod's calibration and its node-ID. It erases the Click personality an NXS Pod of release 1.0, 1.1 or 1.2 holds, the `fxos8700` it was delivered with among them. An NXS Pod of release 1.0 or 1.1 also forgets its mounting direction. Its vectors then come in the sensor's own axes. No command of this release reads the old direction:

```sh
nxs --unit <name> caps
nxs --unit <name> calibrate show
```

`<name>` is the NXS Pod's name in the declaration. `caps` names the Click personality and the value of each parameter after `current=`. The first line of `calibrate show` names the direction, such as `orientation  YAW_90`. On release 1.2 a Click that does not run reads `NONE`. In step 5, declare that Click with those values, and write the direction as its `orientation` (§4.9).

A flashed Jetson is set up by §1 and §3.2, up to the reboot after the first `nxs compose`. Copy the earlier declaration to `/etc/aliensense/suite.yaml` only after that reboot, and begin at step 4. With the earlier file in place, that first `nxs compose` refuses it before it starts the camera buses.

A Jetson that runs JetPack 7.2.1 already needs the hold on NVIDIA's packages too (§3.2). Without it the next `sudo apt upgrade` moves the Jetson to a system release that this release does not serve.

Run the steps in this order:

1. On a host that ran release 1.0, remove its package with `python3 -m pip uninstall -y nxs`.
2. Install the tool with `pipx install --force --system-site-packages --pip-args=--upgrade aliensense-nxs`.
3. Run `nxs install`, which brings the nodes, the assets and the kernel package to the tool's release.
4. Run `nxs generate --draw`, which writes the declaration again with every NXS Pod that answers, whatever firmware it runs.
5. Add your cameras and Clicks to the new file.
6. Run `nxs generate --draw` again, which draws their topics.
7. Run `nxs compose --dry-run`, which names each personality the next step would erase or replace on an NXS Pod.
8. Run `nxs compose`, which pushes this release's firmware to every declared NXS Pod.
9. Reboot where it prints `reboot needed`, before another command starts a camera port. On a Jetson this reboot serves step 3 too. The push then comes with the port's bring-up. If the camera ports stay down after the reboot, reboot once more.
10. Run `nxs compose` again once the port is up, which lands each Click's personality.

Release 1.0 installed its package `nxs` into the user's own Python packages, which the tool's environment reads after its own. `python3 -m pip show nxs` prints `Name: nxs` on a host that holds it. The uninstall removes `nxs` and `nxsd` from `~/.local/bin`, whichever install wrote them last. So it runs before the install line, which then writes the tool's commands there. The install line replaces a tool that pipx or `pip install --user` installed. On JetPack 7.2.1, pip refuses the uninstall as an externally managed environment until it takes `--break-system-packages`.

Until step 4 runs, every command that loads the declaration refuses a file of release 1.2 or earlier. It prints `/etc/aliensense/suite.yaml: this declaration is from before NXS 1.3.0: nxs generate --draw draws it`. `nxs generate --draw` writes the file again from the rig and keeps the file as it was as `suite.yaml.before-draw` (§5.1). The second run in step 6 keeps a copy of its own, and the first copy stays your earlier file. Release 1.0 kept its declaration under `~/.config/aliensense/`, which a camera host does not read (§6.7).

Release 1.3 left a personality on an NXS Pod behind an NXS Hub that the declaration did not name. `nxs compose` of this release erases it. Step 7 names such a personality, `would clear panel (declared empty, the NXS Pod runs an image loaded into RAM)` for one that `run upload` put there. An NXS Pod that does not answer, as with the NXS Hub's supply off, reads `nxs-pod-cam1-a: not read. A compose empties its CLICK socket, since no Click is declared, and what that holds is not known`.

On a host of release 1.3, look before step 2 with `nxs -t i2c -b /dev/i2c-cam1 -a 0x32 describe`, the port's bus and the NXS Pod's `alias`. Its `Personality:` line reads `(none)` where no Click personality runs. A name or `an unnamed image` stands for one that runs, whatever the report's last line says. To keep it, install it with `nxs install <directory>` and declare its Click.

Release 1.3 kept no record of what it landed. So step 7 has no line for your own build of a shipped Click, and step 8 replaces it with the shipped one. Install that build with `nxs install <directory>` before step 8, and it stays.

A serial of digits and one `e`, such as `2031344750465015005e0056`, is written quoted, so no reader of the file takes it for a number. A file that holds one unquoted still loads.

`nxs generate` declares an NXS Pod of release 1.0, 1.1 or 1.2 that answers, behind a link too. It prints `nxs-pod-cam0-a: runs firmware of an earlier interface; nxs compose updates its firmware`. It reads nothing of that NXS Pod's store, so it declares no camera and no Click behind it, and `nxs generate --draw` declares none either. Without step 5 the update ends `declaration: IN TUNE` with no picture. Each camera and each Click takes a node and a connection (§5.1).

An NXS Pod of release 1.2 speaks an earlier interface. `nxs describe` prints its connection, `EARLIER INTERFACE` in place of `ok`, and `! interface: release 1.2, an earlier interface; nxs compose upgrades it`. `nxs compose` pushes this release's firmware through release 1.2's own cells.

Every program but `firmware`, `bootloader`, `reboot` and `confirm` refuses an NXS Pod of an earlier interface. It prints `nxs: the NXS Pod runs firmware of an earlier interface`, then the step. A declared NXS Pod's step is `nxs compose`. An address no declaration names gets `nxs generate`, which declares the NXS Pod.

Release 1.2 places an NXS Pod's camera door one address above its NXS Pod door. A declaration that names the camera door as the NXS Pod ends that NXS Pod's step of `nxs compose` in one line. It reads `declared at the camera door of a release 1.2 NXS Pod, not at its NXS Pod door`, then the row to write, such as `nodes.nxs-pod-cam1-b.parameters.address: 0x30`. The programs at that door refuse the same way (§4.5).

An NXS Pod its bootloader returns to release 1.2.0 holds an empty store. The next `nxs compose` pushes this release's firmware to it again. There is no way back to release 1.2.0.

An earlier release's tool made `/var/lib/aliensense/cam` by itself wherever your user could write the folder `/var/lib/aliensense`, a recorder's output folder among them. After the update the tool reads that shared store (§3.2). It holds no generation where the generations lie in `~/.local/state/nxs`, so `nxsd` brings no port up. `nxs describe --generations` names both places, `no generation in <folder>: generation <N> of <date> stands in <other folder>`. Step 7, `nxs compose`, records the generation in the shared store, and the ports come up. It leaves the files under `~/.local/state/nxs` as they are.

A command line of release 1.2.0 that this release has not prints one line with the command that does its work now. It exits 2 and runs nothing. `nxs switch` prints `nxs switch: a command of release 1.2.0; next: nxs compose`. `nxs imu-front describe` prints `nxs imu-front describe: the node follows describe; next: nxs describe imu-front`. `nxs --unit <nxs-pod> <words>` reads as `nxs <nxs-pod> <words>`, so a live line runs and a retired one prints its line.

A script written against release 1.2.0's `nxs.client` finds the names that left, and what answers for each, in [Interface Description §9.1](../nxs-host-interface/).

**Back to release 1.3.0 on a Jetson.** `nxs compose --rollback` refuses a generation of release 1.3.0, so the way back installs that release again. These steps are for JetPack 7.2.1 and a port `cam1`. They take about seven minutes with one reboot. Run them in this order:

1. Download release 1.3.0's firmware for the NXS Pods:

   ```sh
   curl -fsSLO https://github.com/aliensense/nxs/releases/download/v1.3.0/nxs-assets-1.3.0.tar.gz
   tar -xzf nxs-assets-1.3.0.tar.gz firmware/nxs-v1.3.0-firmware.bin
   ```

2. Stop the port and the daemon:

   ```sh
   nxs down cam1
   sudo systemctl stop nxsd
   ```

   `cam1: parked` is what counts. The line may go on with `, ros2-cam1-B still runs past the stop grace` and end in 1. The second command ends that node.

3. Put that firmware on each NXS Pod, about 30 s each:

   ```sh
   nxs nxs-pod-cam1-a run firmware firmware/nxs-v1.3.0-firmware.bin --allow-downgrade
   ```

   Each run ends on `✓ updated: v1.4.0-0-g<sha> → v1.3.0-0-g427b0def3`. Start no camera port after it, since this release would push its own firmware again. This step comes first because the tool of release 1.3.0 pushes at the port's start, and that push can fail through an NXS Hub.

4. Install release 1.3.0's camera driver package:

   ```sh
   curl -fsSLO https://github.com/aliensense/nxs-jetson/releases/download/39.2.1/nxs-jetson_39.2.1_arm64.deb
   sudo apt-get install -y --allow-downgrades ./nxs-jetson_39.2.1_arm64.deb
   ```

5. Replace the tool by release 1.3.0's:

   ```sh
   pipx uninstall aliensense-nxs
   pipx install --force --system-site-packages --pip-args=--upgrade aliensense-nxs==1.3.0
   ```

   The uninstall is what counts. Without it the second line keeps this release's node packages, and every `nxs` command ends in a Python traceback.

6. Apply your declaration under release 1.3.0:

   ```sh
   nxs install
   nxs compose
   sudo reboot
   ```

   The compose ends on `cam1: reboot needed`.

7. Wait until `nxs describe` reads `declaration: IN TUNE` with each link `up`, about two minutes.

A Click behind an NXS Hub does not come back by itself. Load it by hand, `nxs nxs-pod-cam1-a run upload iam20680`, which ends on `Uploaded and running.` `suite.yaml` stays as it is, also one that `nxs generate` of this release wrote. A value that release 1.3.0 does not know has to leave it before step 6.

**Back to release 1.3.0 on a Modalix.** The order is that of a Jetson, with the Modalix's own driver package and install lines. These steps are for a port `cam0`. They take about ten minutes with one reboot, four of them in `nxs install`. Run them in this order:

1. Do steps 1 to 3 of the Jetson's way back, with `cam0` in place of `cam1`. They are the same on a Modalix.

2. Install release 1.3.0's camera driver package:

   ```sh
   curl -fsSLO https://github.com/aliensense/nxs-modalix/releases/download/2.1.3/nxs-modalix_2.1.3_arm64.deb
   sudo apt-get install -y --allow-downgrades ./nxs-modalix_2.1.3_arm64.deb
   ```

   It ends on `nxs-modalix: reboot to run it: sudo reboot`. That reboot waits for step 4.

3. Install release 1.3.0 into a new environment. The first line puts the one of this release aside:

   ```sh
   mv ~/.local/share/nxs ~/.local/share/nxs-1.4.0
   python3 -m venv --system-site-packages ~/.local/share/nxs
   ~/.local/share/nxs/bin/pip install --upgrade "aliensense-nxs[cyphal]==1.3.0"
   ```

   The commands in `~/.local/bin` lead to the new environment, so `nxs --version` begins with `nxs 1.3.0`. `nxs-camera` comes back with step 4.

4. Apply your declaration under release 1.3.0. The first line keeps this release's udev rules beside those of 1.3.0, which name no camera bus:

   ```sh
   sudo cp /etc/udev/rules.d/99-nxs-modalix.rules /etc/udev/rules.d/98-nxs-modalix.rules
   nxs install
   nxs compose
   sudo reboot
   ```

   The install prints `REBOOT NEEDED`, and the compose ends on `cam0: up, generation <n>`. One reboot after both is enough.

5. Wait until `nxs describe` reads `declaration: IN TUNE` with each link `up`, about two minutes.

`suite.yaml` stays as it is. After your next update, remove the copy of step 4 with `sudo rm /etc/udev/rules.d/98-nxs-modalix.rules`.

## 4. Operating

Set the transport once per shell. The examples use CAN, so substitute your transport flags:

```sh
export NXS="nxs --transport cyphal-can --port can0 --remote-node-id 125"
```

### 4.1 Personalities and parameters

```sh
$NXS run upload iam20680
$NXS describe
$NXS set sample_rate=250
```

`run upload` compiles a personality from the shipped set and runs it. `describe` prints the NXS Pod's status, then every parameter with its allowed values, its default and its current value. A parameter the NXS Pod applies in place is tagged `[apply]`. A `set` of any other re-runs the personality's configure (§6.4 of the Interface Description). `set` re-configures the sensor live, and it takes several `<key>=<value>` pairs in order.

The status block of the NXS Pod's `describe` holds the `Outputs:` block, each field's name, type, scale, offset, unit and semantic. With it the host decodes the sample record without sensor-specific code of its own. A `set` of a name neither the personality nor the device carries answers `no parameter <name>` and lists both families, one ` -` line each. An NXS Pod that answers no parameters at all is not refusing the name. `set` then says `no personality runs on the NXS Pod, so none named <name>`, or that the personality that runs answers no parameters yet, and names the next step.

A full-scale change on an IMU (`set accel_fs=16`) retunes the output scale on the device. Streamed values stay SI with no re-upload.

A personality may expose an upload-time configuration key in addition to runtime parameters. The key serves a choice that changes the compiled image rather than a patchable value. A register whose reserved bits mandate read-modify-write has no runtime personality site, so its value is a compile-time key:

```sh
$NXS run upload iim20670
$NXS run upload iim20670 --param accel_fs=4
```

The first form compiles with the config defaults. The second recompiles with a different full-scale. Changing a config key is a re-upload.

A cam personality takes the same program. It programs the image sensor on the NXS Pod, so it lands in the NXS Pod's `CAMERA` socket instead of running on the sensor runner. The port's bring-up runs it from there under the bus token ([Interface Description §6.11](../nxs-host-interface/)):

```sh
nxs nxs-pod-cam1-a run upload imx900
nxs -t i2c -b /dev/i2c-cam1 -a 0x32 describe
```

`run upload` first compiles a cam personality of that name in a path `$NXS_CAM_PERSONALITIES` names, which a bench sets by hand. Then it resolves the name against the personality store (`/opt/aliensense/personalities/<name>.nxs`, the shipped sealed set). Then it compiles a cam personality of your own installed into the store under that name, or takes an image `nxs install` landed alone there. A camera head's image answers its personality's name, as its source does, and its sensor's compatible. `nxs install` refuses a camera head's image whose name a Click or another head's image in the store answers. It also refuses a Click whose name a head's image answers, and each refusal is one line that names both types.

A cam personality of that name in the store's earlier location, `/opt/aliensense/patches/`, comes after that image. Then `run upload` tries the node packages' images and the click personalities, installed or shipped in the wheel. Then it compiles a shipped cam personality's directory.

Where the name is a camera's, the port's declared sensor decides between a personality of yours and a shipped one of the same name. It also takes a file of either kind: `.nxs`, or a personality's `.py` or `.yaml`.

`nxs run upload <name>` with no node and no transport flags works when exactly one NXS Pod answers on the camera buses. `nxs install <directory>` checks a cam personality of your own and copies it into the store as `/opt/aliensense/personalities/<name>/`, and every port offers it. A camera node's `type` names the store's personality of that compatible before a shipped one. Yours therefore takes the shipped one's place for its sensor. The store holds one personality of a compatible, and the install refuses a second one under another name. Node names of the release mix with directories in one call.

`nxs install <file>.nxs` lands a compiled personality alone, a Click's or a camera head's, as `/opt/aliensense/personalities/<type>/<type>.nxs`. Its type is the compatible the image's identity names, and a node of that type runs the image's own bytes. It runs ahead of a personality of that type in `/opt/aliensense/patches/`, a node package or the wheel, as a source installed into the store does. A personality of that type in a path `$NXS_CAM_PERSONALITIES` names runs ahead of both.

An install replaces the form it lands and never deletes the other one, which may be the only copy. The store holds either the source of a type or its `.nxs`, and the install of the other one is refused. The line names the command that moves the held form to a free name in the home, such as `~/<name>.aside`. The install passes after it. Where the store holds a source as a folder and as a flat pair, a second line names the pair. Before a camera's source installs from there again, its folder needs its old name back.

On a Jetson an installed camera personality joins the boot table of every camera port, also of one that does not use it. That holds for a directory and for a `.nxs`. Beside `nxsd`, `nxs compose` ends with 0 and says nothing of it, and the ports are down after the next reboot. So stop `nxsd` and park the ports first, and one reboot is enough:

```sh
sudo systemctl stop nxsd
nxs down
nxs compose
sudo reboot
```

A port that is down after a reboot comes back by `nxs compose` and one more reboot. A Modalix needs none of this.

A Click or a module personality installed this way runs at the values it was built with. A declared run parameter at another value is refused before anything is sent, with `nxs install <directory>` under it. The source installed in the image's place takes any value. An apply parameter takes any value on the image's program. A personality that names a model asset is installed from its source, where `compose` reads the model's name.

A camera head runs every mode its program runs. A camera head's `.nxs` is refused where its source would be: another store directory holds its sensor, or its name hides a shipped personality. The install refuses an image of another execution model in one line that names the model.

An NXS Pod runs one cam personality. An upload replaces the image its `CAMERA` socket holds, and the click personality in its `CLICK` socket stays. The upload's line reads `Uploaded cam personality <name> to its camera socket; the camera commands run it from there under the bus token.`

The `Camera:` line of the NXS Pod's `describe` names its cam personality and what its NXS Pod door says. It reads `door READY, no mode` before a run set one. The link's rows in `nxs describe cam1` also name the line time and frame length that run achieved. `nxs compose` owns the store and brings it to the declaration (§5.2). The click personality in the `CLICK` socket keeps auto-loading at boot: the sensor runner never loads the `CAMERA` socket's image.

A bare `nxs describe` prints the declaration's verdict, `IN TUNE` or `OUT OF TUNE` with each finding under it. The lines of each port, each NXS Pod, each Cyphal device and each subsystem follow. `nxs describe <type>` prints the personality the store resolves for that type.

### 4.2 Streaming and decimation

```sh
$NXS run view
$NXS run view --raw
$NXS run view --units si
```

`run view` prints decoded samples until Ctrl-C. `--raw` prints the undecoded sample bytes.

`run view` decodes by the personality the NXS Pod runs. Over I²C the NXS Pod names a stored image alone, and the host keeps the name of an image it loaded into RAM. Where it keeps none, `run view` prints `the NXS Pod runs an image loaded into RAM whose name this host keeps no record of`. The line under it is `nxs <nxs-pod> run view -p <personality>`, and the exit status is 1. An NXS Pod that runs nothing prints `No personality loaded.` and exits 1.

An NXS Pod's sample queue has one consumer, since a read releases every record before it. `run view` drains the queue, so run it where no sample bridge of that NXS Pod runs.

The device always publishes canonical SI. The sample table converts display units for readability: kelvin prints as °C, and the column header follows. `--units si`, or `NXS_UNITS=si`, prints the SI values verbatim.

There are two independent thinning stages. The device gate passes every Nth sample to every consumer, and per-SI-subject decimation applies to Cyphal subjects only:

```sh
$NXS set decimation=1
$NXS set decimation.temperature=25
```

```
decimation = 1 (applies live; persists on nxs <nxs-pod> run commission --save)
decimation.temperature = 25 (applies live; persists on nxs <nxs-pod> run commission --save)
```

`set decimation=1` opens the device gate to every sample. The per-subject factor publishes temperature at 1/25th of the sample rate. Each `set` prints the value in effect. The sample FIFO's depth is the third device parameter of the stream path, `$NXS set fifo-depth=N`, where `0` means all the storage holds.

Factors persist with `run commission --save` (§4.4).

For publishing the stream onto ROS 2 topics instead of the terminal, see §5.10.

### 4.3 Multi-node commissioning (CAN)

A factory-fresh node boots at node-ID 125 on the default subjects. Give each node a distinct identity:

```sh
$NXS run commission --show
```

```
node-id  125
  sample             6144
  status             6145
  acceleration       6146
  angular_velocity   6147
  magnetic_field     6151
  temperature        6148
  pressure           6149
  gnss               6150
  scalar             6152
  can-bitrate        1000000/4000000 (fd)
  can-term           off
```

```sh
$NXS run commission --node-id 10
```

```
committed — reboot to apply
```

The command commits the node-ID and keeps it, and the NXS Pod adopts it at the next reboot.

Over I²C the node-ID and the CAN profile are the NXS Pod's device parameters `can_node_id`, `can_bitrate` and `can_data_rate`. `run commission` commits them through the NXS Pod door in one commit, so a refused value changes none of them, and keeps them with `STORE_PERSIST` ([Interface Description §6.7](../nxs-host-interface/)). A bit rate of 0 restores the compiled profile on either transport. There `run commission --show` prints the node-ID and the CAN link without the subjects.

Subject remaps are per-subject Cyphal registers, so they are commissioned over the CAN or serial transport, never through the I²C door. Over I²C `--subject` is refused with `commission: the subject ids are Cyphal registers; commission them over the cyphal-can or cyphal-serial transport`. Identical boards may share subjects, since subscribers disambiguate by node-ID, so remap only on collision with other equipment:

```sh
$NXS run commission --subject acceleration=6246
```

`--node-id 255` makes the node anonymous. The full semantics are in [Interface Description §6.7](../nxs-host-interface/).

The CAN bit timing is commissioned the same way. Verify the new profile on a bench link before deploying, and reconfigure the host interface (§3.3) after the reboot that applies it. `run commission --show` prints the staged profile on its `can-bitrate` line, the one the NXS Pod applies at its next reboot. It reads `1000000/4000000 (fd)` on a factory-fresh NXS Pod. A bare rate commits Classic CAN at that rate, and `0` commits a revert to the default FD profile. The `set` persists the profile in one step, with the decimation and calibration in effect, and the profile applies at the next reboot:

```sh
$NXS run commission --show
$NXS set can-bitrate=1000000
$NXS run commission --show
```

`run commission --can-bitrate 1000000/4000000` stages the pair inside a commissioning run. The supported profiles are in Device Reference §3. A node whose profile does not match its bus is unreachable over CAN. It stays reachable over the serial link and I²C, so rewrite the profile there.

The on-board split termination is part of the same commissioning session. It applies **live**, with no reboot, and is off by default. Turn it on only at the two NXS Pods sitting at the physical bus ends. `run commission --show` prints `off` on its `can-term` line on a factory-fresh NXS Pod. The toggle applies immediately, and the save persists it. An unsaved change reverts at the next power-cycle:

```sh
$NXS run commission --show
$NXS set can-term=on
$NXS run commission --save
```

`run commission --can-term on` folds it into a node-ID session. A live `set can-term=off` on an NXS Pod providing the bus's only end-termination degrades the bus under you. If the link drops before the save, power-cycle: the unsaved change reverts.

### 4.4 Persistence model

Running configuration and startup configuration are distinct. `run upload` runs a click personality from RAM, and it reverts at power-cycle. `nxs compose` keeps each declared NXS Pod's personality in its store, and the `CLICK` socket's image auto-loads at boot (§5.2). `run commission --save` persists identity, subjects, decimation, the running calibration record, the CAN bit timing and the termination selection. The calibration programs of §4.9 leave their result unsaved until `run save` (§4.9). Anything not saved reverts at power-cycle.

```sh
$NXS run commission --save
$NXS describe
```

The NXS Pod's own report (§4.10) names what each socket holds on its `Store:` line. Its `Personality:` line reads `(loaded into RAM; no socket holds it)` after the name of a load the store does not keep. Where the host keeps no name of that load, the line names `an unnamed image`. The parameters then follow under `Personality: an image loaded into RAM`.

### 4.5 Firmware update

The update runs over any transport, with automatic rollback on a failed boot (watchdog + self-confirm). An NXS Pod behind the NXS Hub takes its update over the host link through the NXS Hub, and that rollback is its field recovery. The serial recovery of [Interface Description §7.4](../nxs-host-interface/) needs the NXS Pod's UART, which the coax does not carry.

A declared NXS Pod behind a link of a port that is not up answers at no alias, since only a bring-up maps them. `nxs <nxs-pod> run firmware <file>` then pushes where every NXS Pod straps, `0x30`. Where another link locks too, it holds that link off for the push and gives it back after, as `nxs generate` does. Where the NXS Hub's lock of the link does not read, it pushes nothing and refuses as `run upload` does. On a port that streams it holds nothing off. It prints `<port>/<link>: <nxs-pod> does not answer at the link's aliases, and no link is held off while the port streams; nxs down <port>, then this command again`.

```sh
$NXS run firmware /opt/aliensense/firmware/nxs-vX.Y.Z-firmware.bin
```

```
  nxs-vX.Y.Z-firmware.bin  ━━━━━━━━━━━━━━━━━━━━━━━━ 100%
  ✓ updated: v1.0.0-4-gabc1234 → vX.Y.Z-0-g<sha>
```

The bootloader installs any validly signed image whatever its version, so re-serving an older release is the rollback. To keep that from happening by accident, with a stale wheel or the wrong artifact, the tool names both versions. It asks before it installs an older one:

```
  ! nxs-v1.0.0-firmware.bin is 1.0.0; the NXS Pod runs vX.Y.Z-4-gabc1234
install the older image? [Y/n]
```

Answer `n` and nothing is pushed (exit status 1). `--allow-downgrade` answers for a script, and is what a deliberate rollback passes. An NXS Pod whose identity names no release, a release-candidate tag or an untagged build, is not compared and pushes unquestioned.

The NXS Pod reboots into the new image after the transfer and confirms it on its own. The tool reads the NXS Pod's build identity before the push. It reads it again once the NXS Pod answers after the reboot, waiting up to 30 s. It reports one of three outcomes:

* `✓ updated` with both identities
* `✓ unchanged` when the NXS Pod already ran the pushed image
* `<target>: the push did not take: the NXS Pod answers <build>` (exit status 1) when the NXS Pod answers a build other than the pushed file's. The bootloader refused the image or rolled it back. The line under it is `reflash the release's bootloader and application over a debug probe`. An image another key than the production key signed names that key, with `nxs install` under it.

A file that is not a signed MCUboot image is refused before the NXS Pod is touched, `zephyr.bin` instead of `zephyr.signed.bin`, or a truncated download:

```
  ✗ zephyr.bin: not an MCUboot image (no header magic) — push zephyr.signed.bin, not zephyr.bin
```

`$NXS run confirm` confirms the running image explicitly. The shipped firmware self-confirms after 1 s of healthy running, so the program is idempotent there. It is the required step on a build configured for host confirmation ([Interface Description §7.2](../nxs-host-interface/)).

```sh
$NXS describe
```

The NXS Pod is back, and its `FW:` line names the new image.

If an update is interrupted, the NXS Pod keeps running the old image. The abandoned session releases itself within 6 s, and a `run firmware` retry is enough. A new image that faults, hangs or fails to confirm is rolled back automatically at the next reset (watchdog + self-confirm). Recovery is therefore a last resort, needed only when the application is too broken to boot the normal update path.

`run check`, `run firmware`, `run reboot` and `run bootloader` at the camera door of a release 1.2 NXS Pod refuse before a write, in one line.

The declaration names the door the NXS Pod straps, its `address` row. On a bus no camera connector rides it is the address typed. The line is then `the camera door @<door> is a release 1.2 NXS Pod's, whose NXS Pod door is <door - 1>`. The line under it is the command typed with its address moved to the NXS Pod door. A command that spells no address gets the row `nodes.<nxs-pod>.parameters.address: <door - 1>` instead.

Behind an NXS Hub no declaration names, the address typed is an alias, so the line names it alone: `the camera door @<address> is a release 1.2 NXS Pod's`. Its next line is the row `nodes.<nxs-pod>.parameters.address` with no value. `run check` asks for the strap at such a door alone.

Where a declaration names the NXS Pod at that door, `run firmware`, `run reboot` and `run bootloader` print `declared at the camera door of a release 1.2 NXS Pod, not at its NXS Pod door`. The line under it is that NXS Pod's row with its NXS Pod door, such as `nodes.u1.parameters.address: 0x30`. `run check` reads no declared NXS Pod, and its row names `<nxs-pod>`.

#### Serial recovery

```sh
$NXS run bootloader
```

The NXS Pod reboots into MCUboot serial recovery on the host UART and holds there until an upload completes. There is no window to catch. `run firmware` does not operate in recovery. `$NXS run reboot` is the plain cold reset: no recovery, a staged update swaps in, an unconfirmed image reverts. Upload with `smpmgr` or `mcumgr`:

```sh
smpmgr --port /dev/ttyUSB0 --line-buffers 8 image upload /opt/aliensense/firmware/nxs-vX.Y.Z-firmware.bin
smpmgr --port /dev/ttyUSB0 os reset
```

Recovery runs the port at 115200 8N1, which is the default of every mcumgr client, so no baud option is needed. The application's 460800 does not apply here, and a client pinned to it gets no response.

Every upload prints one warning before it starts, and it is expected on every NXS Pod:

```
WARNING  Error reading MCUMgr parameters: ... rc=<MGMT_ERR.ENOTSUP: 8>
```

The bootloader implements the subset of SMP that recovery needs, and the optional parameters query is not part of it. The NXS Pod answers "not supported", and the client falls back to a conservative frame size. `--line-buffers 8` supplies the value that query would have returned. Without it the upload still succeeds, roughly a third slower.

A recovery upload replaces the application directly. An image left staged by an interrupted update is applied first at the next boot and takes precedence over it. The full procedure is in [Interface Description §7.4](../nxs-host-interface/).

Three entrances reach that state. Each one covers a failure the entrance above it cannot.

| Entrance | Use when |
|---|---|
| `$NXS run bootloader` | the application still answers on a host transport |
| mikroBUS `RST`–`CS` bridge, then reset | the application boots but stops answering |
| reset with no valid image in the application partition | the partition is erased, unsigned, or corrupt. Nothing beyond power is needed |

Throughout recovery the status LED shows two dark winks per second (§4.7).

**Forcing recovery with a bridge.** The NXS Pod tests the mikroBUS `RST` and `CS` pins for continuity once at every reset. A jumper between them forces recovery on that boot, whatever the application is doing. Fitting the jumper needs the sensor removed and the socket pins exposed, which a mikroBUS shuttle-style adapter provides. The MikroElektronika mikroBUS Shuttle is one compatible part.

1. Remove the Click from the mikroBUS socket.
2. Fit the shuttle adapter.
3. Bridge `RST` to `CS` with a jumper. They are the second and third pins from the AN end of the AN-side header, per [Device Reference §2.2](../nxs-device-reference/).
4. Power-cycle or reset the NXS Pod.

The LED confirms the state. Upload as above, then remove the jumper. An NXS Pod reset with the jumper still fitted re-enters recovery.

A seated Click never triggers this. The test requires both pins to follow a driven level through a high phase and a low phase, which only a jumper does.

The version compatibility promises, what MAJOR/MINOR/PATCH mean for your integration, are in [Device Reference §5](../nxs-device-reference/).

### 4.6 Reading samples over I²C registers

An MCU host without Cyphal reads the same data through the register map. It reads the descriptor window once at integration time, then one latched read of the sample record per sample. The record holds the acquisition timestamp, the sequence number and the data in one coherent snapshot, and the host decodes `raw × scale + offset` per field. The record's latch-time field also gives the host a device-clock sync observation per poll. A host that needs every sample, such as a visual-inertial estimator, drains the sample FIFO instead. One read returns the queued samples in order, each with its own timestamp, and a late host loses nothing inside the queue's depth.

Without `--hz`, the I²C `run view` drains the queue every 40 ms at most. It drains as often as half a burst's samples take, every 18 ms for a 250 Hz IMU. The stream hands each sample out one drain interval after it arrived. The ROS 2 bridge publishes it one interval later still, at the sensor's cadence. A sensor slower than 5 Hz is drained five times per sample period.

The NXS Pod serves the queue through a camera run. A host that drains it between its own transactions therefore loses nothing across a mode switch or a trigger conversion. A host that holds off the NXS Pod for the run's painted window loses the samples past the queue's depth in that window. That depth is 85 records by default, 340 ms of a 250 Hz IMU ([Interface Description §6.3](../nxs-host-interface/)). The CAN and serial transports keep delivering through it. The registers, the record and burst layouts and the sync method are in [Interface Description §3–§6](../nxs-host-interface/).

### 4.7 The status LED, and locating an NXS Pod

The green status LED renders the NXS Pod's state as a moving pattern. Two families share the LED, and their backgrounds are opposite. Which family is running is legible before any pulse is counted.

**Normal operation** draws short flashes on a dark background. The count says what executes, and the tempo says health. One flash per second is an NXS Pod alive with nothing executing, and each executing job adds one flash. The jobs are a click personality measuring, and a cam personality whose sensor streams. An NXS Pod running both gives three flashes. A camera head its NXS Pod parked in standby is not a job, which is how `nxs down` leaves each NXS Pod it reaches.

A steady 4 Hz blink replaces the count while a fault stands. The fault is the camera door in FAULT, a click personality fault, or a sensor or head not answering its probe. A click personality fault's error code is readable over the bus. The blink clears on its own when the firmware recovers, and the count returns. Lost samples change no pattern, and the NXS Pod's `describe` reports them (§4.10).

An NXS Pod whose camera streams shows the blink while its Click does not answer. It probes the Click again every second, and the count returns once the Click answers. An NXS Pod whose Click measures shows the blink after a configure its head did not answer. The NXS Pod reads the head's part once at boot and probes the head only inside a configure after that. The count returns at the next configure the head answers.

**The bootloader** inverts that. It holds the LED lit and notches it with dark winks. One wink per second is the image check, and two is serial recovery awaiting an upload (§4.5). Three is an update applying, during which power must stay on. An NXS Pod with no valid image leaves the family, a slow 300 ms pulse per second on a dark background. The application's idle is a 60 ms flick, so a short flick is the application and a long pulse is the bootloader.

Every state in both families moves, apart from identify. A static dark LED therefore always means the NXS Pod is not executing. Exact timings are in the pattern table at [Device Reference §2.3](../nxs-device-reference/).

To pick one NXS Pod out of several identical ones:

```sh
$NXS run identify
```

It works over I²C and the Cyphal transports. On a suite-managed host, `nxs <nxs-pod> run identify` addresses the NXS Pod by its declared name.

### 4.8 Reading device logs

The NXS Pod forwards its own log lines over Cyphal, so a fielded NXS Pod is debuggable without any debug-probe access. Lines at or above a severity floor, warnings by default, arrive as `uavcan.diagnostic.Record` on fixed subject 8184, over serial and CAN alike:

```sh
yakut sub 8184:uavcan.diagnostic.record.1.1
```

Each record carries the device timestamp, the severity and the log text. The floor is the `uavcan.diagnostic.severity` register: write `2` to stream informational lines during a session, and `4` to restore the default when done. The values and semantics are in the [Interface Description §8.2](../nxs-host-interface/). The stream is rate-bounded and sent below data priority, so subscribing never disturbs sample traffic.

### 4.9 Calibration

Per NXS Pod calibration corrects the SI outputs. The raw stream stays raw counts, and a raw sample decoded with the served record reproduces the SI subjects exactly. The transport surface, the record layout and the on-device procedures are in [Interface Description §6.9](../nxs-host-interface/). Every `run calibrate` form leaves its result applied and unsaved, and a power-cycle reverts it. `run save` writes the calibration in effect as the saved record, the one every bring-up of the NXS Pod applies. `run discard` restores the saved record in place of an unsaved result.

Declare the mounting orientation at installation. It is the `orientation` parameter of the running IMU or magnetometer personality, one of the 24 axis-aligned rotation codes (`YAW_90`, `PITCH_180`, `ROLL_90_YAW_270`, …). The code names the sensor frame's rotation relative to the vehicle body, and the NXS Pod composes it onto its calibration:

```sh
$NXS set orientation=YAW_90
```

```
orientation: 0 → 1
```

`set` takes the code's name or its number and applies it live. `describe` lists the parameter with its current number. The SI subjects turn at once. A `run view`, a ROS 2 topic or a Python stream that already runs turns within 2 s. A C program over I²C reads the rotation as it opens its stream, so it opens the stream again.

An NXS Pod whose personality has no such parameter answers `no parameter orientation` and lists the personality's parameters and the device's. In a declaration it is a parameter of the click node, `orientation: YAW_90` (§5.1).

With an orientation set, the vectors of the SI subjects, `run view`, the ROS 2 topics and the Python client come in the vehicle's axes. So a static TF of that sensor states no rotation (§5.10). The ROS 2 bridge says a change once, as `mast: orientation NONE → ROLL_90, its vectors turn from here on`. The `RawSample` stream, the I²C sample record and `run view --raw` stay in the sensor's own axes.

The C library turns the vectors of an NXS Pod on I²C. Over CAN and USB `nxs_stream_decode` applies the calibration and leaves them in the sensor's own axes, so the program turns them itself. Where the calibration does not read as the stream opens, the C library hands out values without the calibration and the rotation. Where it cannot read which Click runs, it leaves out a calibration that belongs to one Click, and prints no line. A Python stream raises an error there.

A Python stream of vectors or angles that starts and cannot read them hands out no sample. `run view` ends in `ERROR: transport I/O failed: …`. The ROS 2 bridge logs `sample stream error: …` and tries again. A stream that already runs keeps what it has and reads again 2 s later. When another Click takes the first one's place, the stream takes the fields and the calibration of that Click within 2 s.

Over CAN and USB an edit of the calibration that nobody committed keeps the calibration from being read. The error then ends in `the calibration changed at each read, or an edit of it stands open: run again, and nxs <nxs-pod> run reboot where it stays`. The restart drops the edit.

Every `run calibrate` form that needs samples (gyro, accel, mag, encoder-zero) first checks that the loaded personality is measuring. A personality whose sensor is not answering declares its vectors but delivers no samples. So the program refuses before any command reaches the device, instead of waiting out the procedure's stillness timeout. The device applies the same gate. A raw procedure start against a personality that is not measuring answers `ENODATA`. The boot-time gyro pass arms only once the personality delivers samples.

Gyro bias. Hold the vehicle still:

```sh
$NXS run calibrate gyro
```

```
hold still — the device is measuring gyro bias
━━━━━━━━━━ 100%
✓ applied on-device
```

The same solve runs once after every power-up, at the Click's first measurement. That is at boot, or when a Click pushed in later first answers. A still Click completes it unaided. A moving one gives up after ~15 s and leaves the stored bias untouched.

Magnetometer: in-situ, mounted in the vehicle. The iron the fit removes belongs to the installation, so a bench calibration does not transfer. Rotate the vehicle through all attitudes:

```sh
$NXS run calibrate mag
```

```
mag calibration — rotate the vehicle through all orientations
coverage ━━━━━━━━━─ 12/14
✓ applied on-device
```

The program auto-stops at sufficient coverage. A stop refused for coverage keeps the collection open, so the program tells the operator to keep rotating and asks again. Any other refused fit, degenerate geometry or a failed self-check, reports its reason and changes nothing. The procedure also runs without the tool, from any Cyphal master:

```sh
yakut cmd 125 0xA00B
yakut r 125 aliensense.nxs.calibration.progress
yakut cmd 125 0xA00C
yakut cmd 125 0xA00D
```

`0xA00B` is `CAL_MAG_START`, and the register read reports the progress. `0xA00C` is `CAL_MAG_STOP`, whose status 0 means the fit solved and applied. `0xA00D` is `CAL_ABORT`, which cancels and applies nothing.

Accelerometer: a bench procedure of six still poses, each axis up and down, then two check poses. The check poses are corner-up, with every axis between 40% and 80% of the reading, and the same flipped corner-down. All are auto-captured on stillness. The solve fits one offset and one scale per axis to the magnitude of gravity. So a pose needs no seating, only its axis within about 37° of vertical.

The check poses take no part in the fit. The run is refused in these cases. A corrected length is more than 3 % off g, a recovered scale leaves 0.8..1.2, or an offset exceeds a tenth of g:

```sh
$NXS run calibrate accel
```

```
accel calibration — 8 still poses, any order:
  +X -X +Y -Y +Z -Z   each axis pointing up, then down
  check               resting on a corner: every axis reads 0.40-0.80 g
  flipped             the same corner pointing down (every axis reversed)
✓ +Z  (0.998 g)
```

A line follows for each pose as it is captured, then the solve and its verdict:

```
solve: scale (1.0132, 0.9871, 1.0044), offset (+0.152, -0.203, +0.248) m/s^2, check poses 0.31% off g
✓ applied (tag Iam20680)
```

Encoder zero. Declare the current mechanical position as zero, the circular mean of 50 samples:

```sh
$NXS run calibrate encoder-zero
```

Inspect and reset:

```sh
$NXS run calibrate show
$NXS run calibrate show --full
$NXS run calibrate reset
```

`run calibrate show` prints the mount rotation the personality's `orientation` parameter holds, each bucket's state with its guard, and the encoder zero. `--full` adds each bucket's M and b coefficients. `run calibrate reset` writes the identity calibration, applied and unsaved, and the `orientation` parameter keeps its code.

Keep the calibration in effect, or drop it for the saved record:

```sh
$NXS run save
$NXS run discard
```

`run save` writes the saved record with `CALIB_PERSIST`, and the device rows stay as they are. `run discard` restores the saved record, so an unsaved solve or reset ends with no power-cycle.

Each solved bucket is guarded by the personality it was solved against. After a sensor swap the stale calibration goes inactive and only the mount rotation still applies. `run calibrate show` names the mismatch, and `nxs describe` prints `! cal: STALE` under the NXS Pod (§5.8). Recalibrate after any sensor change.

Over I²C `run calibrate accel` and `run calibrate encoder-zero` need the whole name of a Click whose name has more than 8 letters. The host has it where it holds the personality, or where a solve of the NXS Pod itself stands in the record, as after `run calibrate gyro`. Without it they write nothing and end in one line, with `nxs install <directory>`. `run calibrate show` reads `unknown` for a bucket whose sensor it cannot tell from the running one.

### 4.10 Discovery and description

A bare `nxs describe` reports the declared machine against reality. It reads each declared port and each NXS Pod on its own bus over the connections that reach it. Two NXS Pods that pin one serial are refused at load, with `merge <a> and <b> into one NXS Pod node` under the line. Where no declaration exists, it reads no bus, prints one finding and exits 1:

```sh
nxs describe
```

```
declaration: OUT OF TUNE (1 finding(s))
  ! no declaration at /etc/aliensense/suite.yaml
```

`nxs generate` writes the first declaration (§5.1). A bare `describe` is read-only on the bus and serves `--json`. Against a declaration, it opens with `declaration: IN TUNE`, or `declaration: OUT OF TUNE (N finding(s))` and each finding with its next steps. Then come the ports, then each NXS Pod on its own bus under its name, a silent one with `NO ANSWER` (§5.8).

A port whose owner runs on another machine opens its lines with `<port>: owned by <owner>: read-only`. A port whose bring-up `nxsd` runs at that moment prints `<port>: nxsd is bringing the port up, started <N> s ago (<step>)` alone. The line under it is `  - journalctl -u nxsd -b`, the journal that logs each step.

With an NXS Pod's address, `nxs -t i2c -b <bus> -a <address> describe` is that NXS Pod's own report. So is `nxs describe <nxs-pod>` while no `nxsd` runs. It holds the serial, the firmware, the personality, the VM and runner state, the store, the sample count and the `Outputs:` block. The personality's parameters follow at their current values, read once. A parameter read that fails prints one `could not read live parameters` warning, and `describe` exits 1.

Beside `nxsd`, `nxs describe <nxs-pod>` prints the node instead, with its ports, pins and programs. A bare `nxs describe` names each NXS Pod's firmware and click personality there.

The report of an NXS Pod whose Click fails its probe reads no parameter. It ends in the Click's fact with its next step, in place of the parameters. An empty socket is a state the report states, and `describe` exits 0. A Click that answers and fails the probe exits 1. With `--json` that document carries no `parameters`, and `describe` exits as the report does.

A socket nothing answers in reads `nxs-pod-cam1-a: no Click answers in its socket (iam20680)`. A Click that answers and fails the probe reads `nxs-pod-cam1-a: the Click in its socket answers at 0x69 and fails the probe of iam20680`. On SPI no address latches, so the fact reads `no Click answers in its socket, or it is not the one the declaration names`. A Click whose probe passed and that has sent no sample yet reads `nxs-pod-cam1-a: its probe passed and iam20680 has not measured yet`, with `retry once it measures`.

The report of an NXS Pod whose head failed its last configure ends in the head's fact, after the Click's parameters, and exits 1. It reads `nxs-pod-cam1-a: no head answers on its head connector (imx900)`, or `the head on its head connector answers and fails the probe of imx900` for another part. Both facts print where both connectors failed. With `--json` the document keeps its shape and `describe` exits 1.

Over I²C it also holds the cam personality the NXS Pod runs, with its NXS Pod door's state. That line reads `Camera: Imx900 (door READY, mode 1)`, and `no mode` before a run set one. A commit that failed reads `door FAULT, ERROR <errno>: <reason>`. A cam personality the NXS Pod stores and does not run reads `Camera: Imx900 (CAMERA socket, stored, not running)`, named by its directory entry. `Camera: (none)` means the `CAMERA` socket is empty.

### 4.11 A camera link in a GStreamer pipeline

`nxssrc` is a live GStreamer source of one camera link's frames, the `gstreamer` node (§3.6). It needs no `nxsd`. Where `nxsd` or `nxs-camera` serves the link, the element attaches to the link's owner and opens no session (Several programs on one link). It opens the link by its capture file, which `nxs compose` writes into the generation it records, and by the capture record `nxs up` writes (§5.10). The capture file is `<generations>/current/capture/<port>-<link>`, under `/var/lib/aliensense` on a provisioned host. It loads the frame library the capture file names into `libnxs` and opens the link's session at the pipeline's start.

A pipeline that opens the link itself holds the link's claim, and the store's claims are the operator's. So it runs as the user who runs `nxs`. Another user's ends on `cam0/A: the store's claims are another user's: run the pipeline as the user who runs nxs`, and so does one run with `sudo`. Such a pipeline makes no directory and no file in the claims. The store's `run/` directory is made by the operator's `nxs` commands and `nxsd`, never by a pipeline. Where it is missing, the pipeline ends on `cam0/A: the link's claim did not take (No such file or directory)`.

A claim another process holds refuses the pipeline with that holder's line. A claim only readers keep past the take's tries reads `a process that wrote no line`, never the line of a holder that ended.

| Property | Value |
|---|---|
| `port`, `link` | the link, `cam0` and `A`, whose capture file lies in the generation the host runs |
| `capture` | a capture file's path, in place of `port` and `link` |
| `format` | `mono8`, `rgb8` or `nv12`, the image the session opens in, in place of the capture file's. On a served link the owner's, `rgba8` for a Jetson colour link's device buffers |
| `owned` | `true` where the link has an owner: the element waits for the owner's socket and never opens the link alone. An encoder node's start sets it where the root draws the link's camera node |

The caps are `video/x-raw` at the link's geometry and rate, in `RGB`, `GRAY8` or `NV12`. The capture file names `rgb8` for a colour camera and `mono8` for a monochrome one. Each buffer holds its planes at the strides the caps state. The element prints one line as its stream starts:

```
nxssrc0: cam0/A framos,imx900 1920x1080 RGB 30 fps, stamps hardware
```

Each buffer's PTS is the frame's stamp on the pipeline's clock, under the same law as the camera node's `header.stamp` (Camera stamps, §5.10). The element reads the monotonic clock and the pipeline's clock in one bracket per frame, before the copy. A `GstReferenceTimestampMeta` with the caps `timestamp/x-nxs-frame` carries the frame's start of frame in nanoseconds on `CLOCK_MONOTONIC`. Its duration is the capture stack's exposure of the frame, 0 where the stack states none. Two links in one pipeline pair by that stamp. The buffer's offset is the frame's index in the link's sequence.

The element reports a latency of one frame period, raised to the stamp's lag as measured over the stream's first 32 frames. A frame that arrives while the port Context holds the link down is not handed on. A port whose Context no owner wrote streams, and the element says nothing of its links. The end of the stream is EOS. Six seconds without a frame, or a frame the frame library does not hand over, is an error on the bus.

**The port's output restart.** On a Jetson a session opened on a running output takes no frame. The capture file of such a host names the port's output restart and its wait, 1000 ms on a Jetson. A first session with no frame by then restarts the port's output under itself, once. It loads the runner libraries the file names, then runs the NXS Hub's `gate-off` and `gate-on` schedules on the port's bus. The element puts one line on the bus, `cam0/A: no frame in 1000 ms: the port's output restarted under the session`.

A restart that fails puts a warning on the bus, with the failing step and its reason in brackets. A port whose gate does not run without the tool names no restart, and the element's line at the stream's start ends `, no output restart`.

A restarted output hands its first frame some frame periods later, two at 2 fps on the rig. A second silence of the wait and four frame periods ends the stream. It says `cam0/A: the session takes no frame from the port's running output` and names `nxs up cam0`. A session beside a delivering one takes frames at once and restarts nothing.

**A port whose links start together.** A SiMa Modalix's receiver reads every lane at rest at each channel's start, and it refuses a session that opens on a running output. The capture file of such a host names the link's lone start. That is the port's gate, the link's camera and its stream row, each other camera with a stream row and the lanes' settle, 300 ms.

`nxs up` leaves every camera of the port streaming, and a camera that streams into a channel nobody captures overflows the receiver. So the element parks every camera of the port and closes the NXS Hub's output gate, waits the settle and opens its session. The gate opens 3 s after it closed, ten settles, so a link of the port that opens meanwhile opens behind it too. Then the element waits the settle again and starts its link's camera alone. A refused open opens the gate again and leaves the camera parked.

Another camera's park is a soft step, as each head's park of `down` is. A link whose NXS Pod is unplugged answers no write and streams nothing. So a park that fails is one warning, `cam0/A: the camera of cam0/B did not park (…), going on`, and the session opens.

Each switch runs on the port's bus under its lock, and the element puts no line of it on the bus. Another program may hold the lock for a while, as another link's start or `nxsd`'s read of the port does. The element waits up to 10 s for it.

The links of a port learn of each other through a file in the state store, the port's start mark. A start waits at most 13 s for another link that hangs in its own. On a full disk a start says `cam0/A: the port's start mark did not write (No space left on device), going on`. A link that starts after it does not see it, and both can stall. A start that finds another link in the file ends on that line without `, going on`. Free space on the store's disk, then start the links again.

A gate switched under a running stream stalls both of the port's links. So on a Modalix a start beside the other link's stream asks that link to leave and join it. The streaming `nxssrc` or camera node says `cam0/A: the port's start asks the link to rejoin: the session opens again`. It closes its session and opens it again inside the new start, and both links stream. The rejoined link's frames stop for a few seconds, and its process stays. Two sources of one pipeline, and two pipelines that open at once, share one closing of the gate.

A link counts as streaming until its session closes. The close writes that on the port's bus, so it waits up to 1 s where another program holds the bus. Past that wait the link counts as streaming for every other program until its own ends. Their start of either link is then refused with `the port already streams`. End that program, not its pipeline alone.

A C program that wants both links of a port opens them at once with `nxs_frames_open_link`, each on a thread of its own. On a Modalix the later one has 3 s to join. One that opens the second link later stops both links for good, while both calls succeed and only the kernel's log names the stall. An `nxssrc` that starts beside such a session of its own program does the same. Close the first session, then open both. `nxs down cam0` and `nxs up cam0` bring stopped links back.

The call stands in a private header, so a program that uses it is built again with each release.

A consumer attached to the rejoined link's frames stays attached. One that takes its device buffers connects again to the new session's buffers. An `nxssrc` whose downstream holds a frame's own memory leaves only once the frame came back, since the frame lies in the session's buffer. A sink that keeps its last sample holds one, so a start beside it refuses as below, and that pipeline streams on.

The delivery count of `nxs up` and `nxs.camera.frames` read no ask. A start beside one of them waits 10 s and refuses with `cam0/B: on this host a port's links start together, and the port already streams (cam0/A, a Python frame source, pid 4321): run the port's camera nodes under nxsd, or end the other session first`. The count beside such a consumer refuses the same way and adds `  - end it: the link's owner, where the declaration draws one, then serves every consumer (nxs-camera cam0 A where nxsd is stopped)`. A second session of the same link refuses at once.

**Zero copy.** The caps of the element after `nxssrc` choose each frame's memory, once at the pipeline's start. A downstream whose caps name a device memory gets the frame's own memory, as `nvvidconv` does with `memory:NVMM`. A downstream that names only system memory, or takes any caps, gets one copy of each frame. `fakesink` and a bare `appsink` take any caps. The frame's own memory goes back to its session when the pipeline frees the buffer. A lone session's depth bounds the frames in flight, 4 on a Jetson, the capture record's `frames_depth`.

A pipeline that holds that many frames waits for one to come back, and the element warns once, `cam0/A: downstream holds every frame of the session's depth`. A downstream slower than the link loses frames, and the capture goes on. A frame the capture numbers and never hands out, as a Jetson's frame cut short, is lost too. Each buffer's offset is its frame's number, so a gap in the offsets is a lost frame. The element warns once, at the first gap, `cam0/A: a gap of 2 in the frames' numbers: downstream is slower than the link, or the capture did not hand those frames out`.

Where the frame library names the frame's device memory, the element offers `video/x-raw(memory:<kind>)` beside system memory. Each buffer's memory is then that memory's descriptor, read-only and with no video meta. On a Jetson the kind is `NVMM`, so `nvvidconv` and `nvjpegenc` take the frame with no copy. Where the frame's dmabuf holds its image, the element offers `memory:DMABuf` too, with the planes in a video meta:

```sh
gst-launch-1.0 nxssrc port=cam0 link=A format=nv12 ! nvvidconv ! nvjpegenc ! fakesink
```

A caps filter after the element forces a memory, as on any GStreamer source. `nxssrc port=cam0 link=A ! video/x-raw ! videoconvert ! video/x-raw,format=RGBA ! nvvidconv` takes a copy. `nvvidconv` takes RGBA from system memory, not 3-byte RGB, so `videoconvert` makes RGBA first. `nxssrc port=cam0 link=A ! 'video/x-raw(memory:NVMM)' ! fakesink` takes the device memory. A device memory that the frame does not ride in falls to a copy, unless a caps filter forces it. A forced one ends at the negotiation, as `cam0/A: downstream takes no memory:DMABuf buffer and no copy` on a host without `NVMM`.

A frame whose buffer holds no image of the session's format rides in no device memory. On a lone Jetson session that is `rgb8`, whose buffers are RGBA, so a device memory takes `format=nv12` or `mono8`. A forced one ends with `cam0/A: the frame library's buffer holds no rgb8 image to hand on, and downstream takes no copy`. A `memory:DMABuf` downstream that reads no video meta ends where the rows run past the pixels. A SiMa Modalix frame carries no device buffer, so a Modalix pipeline takes a copy.

**Several programs on one link.** A second session on a link's camera fails both. So one process a link holds the session, the link's owner, and every other consumer attaches to it through the link's frames socket. Under `nxsd` the owner is the link's camera node, and every consumer attaches by itself. With `nxsd` stopped, `nxs-camera` runs the owners (With no nxsd). A link the declaration draws into no `ros2` node has no owner, so one program reads it. With `nxsd` running, two pipelines, a Python script and the ROS 2 topic read one link at once:

```sh
gst-launch-1.0 nxssrc port=cam0 link=A ! videoconvert ! autovideosink
gst-launch-1.0 -e nxssrc port=cam0 link=A ! queue ! videoconvert ! video/x-raw,format=I420 ! x264enc speed-preset=ultrafast tune=zerolatency ! mp4mux ! filesink location=a.mp4
NXS_PYTHON=$(head -1 "$(readlink -f "$(command -v nxs)")" | cut -c3-)
"$NXS_PYTHON" -c "import nxs.camera as c; [print(f.index) for f in c.frames('cam0', 'A', count=3)]"
```

On a Jetson `x264enc` encodes in software. Its Y444 encode at the default preset falls behind the link, so the port skips its frames. So the recorder names I420 and the `ultrafast` preset.

The script imports `nxs`, which the system's `python3` does not carry. So it runs on the interpreter of the tool's own environment, which the first line of `nxs` names.

An attached consumer opens no session, switches no gate and takes no control event. It asks the owner for each frame and gets the newest one it has not had. A copy seat holds one frame at a time and a device seat two. So a pipeline that stalls loses its own frames alone, and the capture never waits for it. A pipeline that needs a backlog adds its own `queue`, as the recorder above does.

The owner's lines in `journalctl -u nxsd` name each consumer by its program and pid, `cam0/A: gst-launch-1.0 (pid 4312) attached`. A consumer whose program name does not read is `a consumer (pid 4312)`.

A link offers 8 seats. On a Jetson 2 of them are device seats at most. A stream at 2432x2048 offers 6 copy seats, since a link's copies take 128 MiB at most. A consumer past the last seat ends with `cam0/A: every seat of the link's frames is taken (8)`. An attached element hands on the owner's format, so `format` is empty or names it. Another format ends with `cam0/A: the link's frames are rgb8, not nv12: convert in the pipeline`.

An attached consumer rides through the owner's restart, `nxs up` and `nxs set`. It rides through a restart of `nxsd` by its unit too, after `nxsd` ends itself or is killed. It waits with no bound of its own. `nxssrc` says one line for a wait longer than 2 s, then the gap's length:

```
cam0/A: the link's owner serves no frame now: waiting
cam0/A: frames again after 14 s
```

After a restart the stream may carry another size, format or rate. The element negotiates its caps again and ends with `cam0/A: the link's frames are now rgb8 2432x2048, which downstream does not take` where downstream refuses them. `nxs.camera.frames` reads each frame in its own size. Once nobody serves the link, because `nxsd` stopped, `nxs-camera` ended or the declaration dropped the link, each consumer says `cam0/A: the link's owner ended` and ends.

**Device buffers on a served link.** A downstream that names a device memory takes a device seat, the capture's own buffer, and neither process copies the frame. It loads the host's frame library from the capture file to take the buffer, and opens no session with it. On a Jetson the buffer is `memory:NVMM`. A colour link's buffers are RGBA, so the caps read `RGBA` and `format` takes `rgba8` there:

```sh
gst-launch-1.0 nxssrc port=cam0 link=A ! nvvidconv ! nvjpegenc ! multifilesink location=a-%05d.jpg
```

A device seat holds two frames, one in flight and one a sink keeps as its last sample. So a pipeline into a display or a `fakesink` runs with no property. A pipeline that keeps more stalls the seat, such as a `queue` that holds device buffers before a sink that keeps its last sample. Once the seat has waited 2 s, the element warns `cam0/A: downstream holds both frames an attached seat may hold`. Drop the element that holds frames, or give the sink `enable-last-sample=false`.

On a Jetson a link offers 2 device seats, and they share the owner's 4 buffers. Seats that keep up hold the same two frames. Seats out of phase hold 2 buffers at most, and a seat whose frame would take a third skips that frame. A third downstream that names a device memory takes a copy seat instead, and the element says so once on the bus, `cam0/A: every device seat of the link's frames is taken: a copy seat instead`. A third caps filter of device memory ends with the owner's line, `cam0/A: every device seat of the link's frames is taken (2): take a copy seat, or end a consumer`.

**What a SiMa Modalix serves.** A Modalix owner serves copies, so a pipeline on a served Modalix link takes a copy seat. A downstream that names a device memory there takes a copy seat too, and the element says so once, `cam0/A: the link's owner serves no device buffer: a copy seat instead`. A caps filter of device memory there ends with `cam0/A: the link's owner serves no device buffer: take a copy seat`. Both links of a port stream together under the port's owners, and pipelines attach to either link.

**With no nxsd.** `nxs-camera <port> [<link>]` runs a port's owners on a host where `nxsd` does not run. It starts each link's owner by the command line of the link's consumer row, as `nxsd` does. It stays their parent until SIGINT or SIGTERM:

```sh
sudo systemctl stop nxsd
nxs-camera cam0
```

It serves each link of the port whose owner the declaration draws, or the one link named. A link's owner is the camera node of a drawn `ros2.frames` connection. The owners' lines print in its terminal. Once it ends, each attached consumer says `the link's owner ended` and ends. It exits 0 after SIGINT or SIGTERM and 2 for a command line it does not read. It exits 1 on a refusal, or once every owner ended by itself.

An owner's start that ends, by itself or killed, takes its camera node with it. `nxs-camera` sends the node SIGTERM, then SIGKILL past the row's grace, and its stop does the same.

Each owner claims its link when it opens it. So a second `nxs-camera` on the link refuses with the holder's line, `cam0/A is held by <holder>: stop it, then run this again`, and exits 1. Beside a pipeline that opens the link itself, the holder reads `nxssrc (pid 4411)`. Beside a running `nxsd` it refuses with `cam0: nxsd (pid 812) serves the port's cameras: nxs-camera starts none`, since `nxsd` starts the owners itself.

With no composed generation, `nxs-camera` refuses with `cam0: no composed generation holds the port's image` and `nxs compose` as the next step. A port the current generation holds no root of reads `cam0: the current generation holds no root cam0 (roots …)`, with `nxs describe`. It refuses a link whose owner the declaration does not draw, `cam0/C: no consumer of the link is drawn in the current generation`, with `nxs generate --draw`. It does not judge or restart the host's capture service, and it does not join a link whose camera faulted. A generation `nxs compose` lands later takes effect at its next start.

**A link nobody serves.** With no starter running, `nxssrc` opens the link's session in its own process and holds it alone, as the rest of this section describes. `nxs.camera.frames` opens no session and refuses with `cam0/A: no owner serves the link's frames: where the declaration draws the link's camera node, start nxsd, or run nxs-camera cam0 A where nxsd is stopped`. A second consumer beside a lone pipeline ends with the holder's line and the next step:

```
cam0/A: a GStreamer pipeline (pid 5120) holds the link's capture session alone
  - end it: the link's owner, where the declaration draws one, then serves every consumer (nxs-camera cam0 A where nxsd is stopped)
```

A count of the port's frames refuses beside a lone pipeline, naming its pid. `nxs compose`, `nxs up` and a counted `set` refuse before they write where they would bring that port up. `nxsd` starts neither a port's bring-up nor a camera node beside a pipeline that holds one of its links, until the pipeline ends.

A pipeline that starts once `nxs compose` has handed `nxsd` its generation defers the port's bring-up. The compose then ends its wait at once in the pipeline's line, exit 1.

The frames socket exists on Linux alone. Elsewhere `nxsd` binds none and says nothing of it. There `nxssrc` opens the link alone, and `nxs.camera.frames` refuses with its line.

A host with no `nxsd` keeps no watch on its ports. A lost link is not marked down, and a restart of the capture service leaves the links unnumbered until the next `nxs up`. A session on a camera number of the ended run is refused, and the element says `the capture service restarted since the link was numbered, and nxs up cam0 numbers it again`.

**A head with no NXS Pod.** On a SiMa Modalix the element takes a passive node's control events beside its session, as the camera node does (§5.11). It puts a `camera controls` line on the bus at each change of how the camera follows them. `camera controls: followed` is an info, and every other state a warning, `camera controls: not followed: the camera is not configured` with `nxs up cam0` under it.

## 5. Suite provisioning

A host with several NXS Pods is described once in a declaration and converged with one command. Its NXS Pods may sit behind an NXS Hub's GMSL link windows, on CAN segments and on serial links. The declaration is your intent, written by hand. A separate state file records what the tool learned: the serial each NXS Pod without a `serial` pin last reported, applied versions.

| File | Role | Default location |
|---|---|---|
| `suite.yaml` | declared intent | `/etc/aliensense/suite.yaml` on a camera host, a Jetson or a SiMa Modalix, and under root. On another host that file when it exists, else `~/.config/aliensense/suite.yaml` |
| `state.yaml` | tool-recorded facts | `/var/lib/aliensense/state.yaml` with the shared store (§3.2), else `~/.local/share/aliensense/state.yaml` |
| generations | what each `nxs compose` recorded, the last five | `/var/lib/aliensense/generations/` with the shared store (§3.2), else `~/.local/state/nxs/generations/` |
| firmware store | signed images, matched by header version | `/opt/aliensense/firmware/` |
| personality store | installed personalities, override the shipped set | `/opt/aliensense/personalities/` |

A camera host, a Jetson or a SiMa Modalix, has one declaration, `/etc/aliensense/suite.yaml`. Every command reads it, whoever runs the command, and `nxsd` runs the generation the last `nxs compose` recorded from it. `hardware.yaml` lives beside it. `nxs compose` makes `/etc/aliensense` for the `i2c` group (§3.2), so `nxs generate` and an editor write there without `sudo`. Before that step `nxs generate` makes the directory the same way and asks for the password once.

A declaration left under `~/.config/aliensense/` on a camera host is not read. `nxs compose` and `nxs describe` refuse it and print the `mv` that moves it, with its `hardware.yaml`, to `/etc/aliensense/`.

### 5.1 Declaration

Generate the rig's files from what is plugged in, then declare intent:

```sh
nxs generate
nxs <nxs-pod> run identify
```

`generate` scans every camera port and the bare buses, writes `hardware.yaml` on every run, and seeds `suite.yaml` only when there is none. On a camera port it reads the NXS Hub, each of its links through the root its owner holds, and the NXS Pod riding it. A link the NXS Hub reports unlocked is `link not locked, nothing behind it`. The scan opens no window: it reads each NXS Pod at the alias its link takes, so each NXS Pod is named on its link. A link the NXS Hub runs off is the exception, as a compose of the other link alone leaves it. The first file holds what is connected.

On a SiMa Modalix whose declaration leaves a camera connector free, `generate` ends with `nxs host: no capture modes for <port>` and exit 1. It ends so without a declaration too, and it writes neither file. Copy a rig profile in its place:

```sh
cp /opt/aliensense/profiles/pod-with-click.yaml /etc/aliensense/suite.yaml
```

Edit the copy to the rig, then run `nxs compose`. `nxs install` has typed the profile's host as `modalix` already. Leave each camera node its `mode`, since a Modalix takes RAW10 alone. `nxs generate --freeze` and `nxs generate --draw` run there.

The seed is written in the form below, by the writer `nxs generate --freeze` uses too. It declares each node that answered: the NXS Hub, each link's identified head and its NXS Pod, and the personality each NXS Pod runs. A Click that answers on SPI, where its personality starts with I²C, gets `bus: spi`.

A port's mode, rate and sync come from what its root runs, a link's mode and rate only from a run of the seeded camera. A node takes its name from its place, `nxs-hub-cam0` for the NXS Hub on `cam0` and `camera-cam0-a` for the head on link A. An NXS Pod is `nxs-pod-cam0-a`, an NXS Pod on a bus behind no link `nxs-pod-<bus>-<address>` as `nxs-pod-i2c-cam0-30`, and an NXS Pod's click `click-<nxs-pod>`. The seed states no bus where the host resolves the connector's name to it, and no port where nothing answered.

Every I²C address the seed states is in hex as the tool's lines name it (`address: 0x36`). The seed is drawn to its topics as `nxs generate --draw` draws a file (below). An existing declaration is never touched.

An NXS Module on the host's USB that serves the rows of its outputs is seeded with its NXS Hub. A flat cable takes the NXS Hub's `csi` output to a camera connector, and no host senses that cable. So the seed puts the cable on the one connector whose rows take the rows' lanes, lane rate and virtual channels. That connector must also hold nothing the declaration names. The run reads the NXS Module and decides the connector before it scans any connector, and it opens no bus of that connector.

The run sends a USB serial port nothing until a heartbeat names a node there, so the NXS Module's text log port sees no byte. Where two connectors fit, the run scans nothing, writes nothing and names a command for each:

```
nxs generate: usb-Aliensense_NXS_Module_0001-if00: its csi output fits cam0 and cam1, and no host senses which one its cable reaches: nxs generate cam0, or nxs generate cam1
```

Name the connector the cable reaches:

```sh
nxs generate cam0
```

The seed names both nodes for that connector, `nxs-module-cam0` and `nxs-hub-cam0`. It joins the NXS Module's `serial` to the host's port named for the USB device, `host.usb-Aliensense_NXS_Module_0001-if00`. It pins the NXS Module's `node_id` at the node-ID its heartbeat names, and `nxs compose` reads the module there.

A row the named connector does not take is refused with both numbers, as in `cam0 takes 2 lanes, and the device sends 4`. A module that serves no rows seeds no camera port, and one line says so. One whose rows do not read seeds none either, and its line says the read failed. A host package that offers no port for the USB device seeds none, and one line names the device and the host package.

A declaration that already joins the NXS Module to a connector keeps it there, and a second `generate` writes nothing.

A word that names no connector of the host is refused before any device is read, whatever answers on USB:

```
nxs generate: the host has no camera connector cam7, and it has cam0 and cam1
  - nxs describe jetson
```

Against a kept declaration that lacks the NXS Module, `generate` reads it all the same and writes nothing. One line names it and its connector, and `hardware.yaml` beside the declaration holds its nodes and cable to copy in:

```
nxs-module-cam1 on serial /dev/serial/by-id/usb-Aliensense_NXS_Module_0001-if00 node 125 drives host.cam1 and is not declared — declare it in /etc/aliensense/suite.yaml, then nxs compose
```

Where every connector holds a declared node, or no free one takes the NXS Module's rows, the line names that reason instead. The run still scans the declared connectors, writes `hardware.yaml` and ends 0:

```
nxs-module on serial /dev/serial/by-id/usb-Aliensense_NXS_Module_0001-if00 node 125: every camera connector holds what the declaration names — declare it in /etc/aliensense/suite.yaml, then nxs compose
```

Without a declaration, the same reason ends the run, and it writes nothing. A named connector that does not take the NXS Module ends it the same way. Each such refusal names its next step under its line:

```
nxs generate: usb-Aliensense_NXS_Module_0001-if00: cam1 holds what the declaration names
  - declare it in /etc/aliensense/suite.yaml, then nxs compose
```

A connector that holds a declared node names the declaration, as above. Rows that no connector takes name `nxs describe nxs-module`, which lists what the NXS Module states.

`nxs compose` then reads the rows over that port (Interface Description §6.16). It sends the NXS Module nothing, since the module runs the graph it stores:

```
nxs-module-cam1: describes the streams of cam1 and runs its own graph; compose sends it nothing
```

Against a kept declaration, `generate` compares each head it named with the type of that link's camera node. A probe or an identity register names a head. A head the declaration types otherwise ends the run on its fact and its edit, in place of `next: nxs compose`:

```
cam0/A: MISMATCH: declared framos,imx335, answers as framos,imx900
set nodes.camera-cam0-a.type: framos,imx900 in /etc/aliensense/suite.yaml, then nxs compose
```

A head seeded unverified, or one the scan did not probe, is no mismatch. `--json` lists each mismatch under `mismatched`, with its link, its camera node, the declared type and the type that answers.

A declaration states its release as its first key, the major and minor numbers as text, and the seed states it so: `nxs: "1.4"`. The tool reads a file of its own major release, a later minor among them. A file of another major release is refused, and the line names both releases. A file with no `nxs` key, or of a release before 1.3, is from before NXS 1.3.0. That includes the 1.0 form with `ports:` and `units:`. It is refused in one line, which names the command that draws it:

```
/etc/aliensense/suite.yaml: this declaration is from before NXS 1.3.0: nxs generate --draw draws it
```

`nxs generate --draw` draws the declaration, and `-c` names another file. It writes the key and adds the `ros2` node. Each camera link's frames output feeds `ros2.frames` and a JPEG encoder, whose output feeds `ros2.frames` too. Each Click's samples feed `ros2.records`. It draws only what has nothing drawn from it, so a second run changes nothing. The drawn file keeps its comments and its order of keys, and the file as it was stays beside it as `suite.yaml.before-draw`.

A later drawing writes over no copy. It keeps its own as `suite.yaml.before-draw.2`, then `.3`, and its line names it.

`suite.yaml` may be a link, for example into a repository. A command that writes `suite.yaml` or `hardware.yaml` puts a plain file in the place of a link. The file the link names stays as it was, so `--draw` makes no copy, and its line names that file. The written file keeps the mode of the file it replaces. It keeps no extended attribute and no access control list.

Where you may not write the folder, the command writes through `sudo`. Root then runs the Python that `nxs` itself runs in. A `sudo` that allows named commands alone has to allow that Python, and root has to be able to read it. Whoever may run a Python through `sudo` may do anything as root, so give that right to a person who may have all of it.

A file of the form release 1.2.0 wrote states `api: 3`. Its node names and ports are not those of 1.3.0. So `--draw` writes it again from the rig, as `nxs generate` writes a new one, then draws it. The old file stays as `suite.yaml.before-draw`, and one line names it for the parameters it pinned:

```
/etc/aliensense/suite.yaml: written again from the rig, as nxs generate writes a new one: /etc/aliensense/suite.yaml.before-draw keeps the parameters the earlier file pinned
```

NXS Pods reached at their aliases still answer together at the address they strap. The bus settles their replies to the AND of their bytes. The bare-bus sweep declares no NXS Pod there. It also refuses a serial that is the AND of two serials it read on the same bus, and a firmware string outside printable ASCII. A `scan:` line names each refused answer.

An NXS Pod plugged on a link no declaration names is found as any other. The scan writes the link's serializer first, then reads the NXS Pod at the alias the link takes.

On the port's only locked link, the scan also reads the NXS Pod, a camera door and a bare head where they strap. A serializer holds no alias until `compose` maps one, as after the NXS Hub's power came up. The NXS Pod is seeded at its link's alias pair either way.

Where both links lock, both links' devices answer at a strapped address. A link that shows nothing at its aliases is then read alone. The NXS Hub holds the other link off while the scan reads where the rider straps. Then the NXS Hub retrains both links as it found them. One `generate` on an NXS Hub fresh from power-up declares both NXS Pods and their cameras this way. A `generate` stopped by Ctrl-C mid-read also gives the links back.

A `generate` killed mid-read leaves the other link held off, and the next `generate` gives it back before it reads the links. A dry run and a port that `nxsd` runs give nothing back. An NXS Hub that does not answer prints its `does not answer` line, and a later `generate` gives the link back once it answers.

A link where nothing answers even alone says so:

```text
cam0/B: nothing answers at the link's aliases, nor where a rider straps with the other links held off; declare what rides it from a rig profile in /opt/aliensense/profiles/, then nxs compose
```

Copy the rig profile of the hardware to `/etc/aliensense/suite.yaml` (§3.2), then run `nxs compose`. A link that does not lock with the other link held off prints `cam0/B: the link does not lock with the other links held off;` and the same next step.

A link that locked before the scan held it off and does not lock again once the scan gives the links back says so:

```text
cam0/B: the link did not lock again when the scan gave the links back; check its power and cabling, then nxs generate
```

Take out every NXS Hub's supply, shut the host down and take out its supply (§2.3). Check the link's cable and the NXS Pod's power. Afterwards the host's supply goes in first, and every NXS Hub's once the host has started. Then run `nxs generate` again. A push of `run firmware` at the strap prints the same line after it and exits 1 (§4.5).

A port that `nxsd` runs is never held off, since that would drop its streams. Its link prints this line instead:

```text
cam0/B: nothing answers at the link's aliases, and no link is held off while the port streams; nxs down cam0, then nxs generate
```

`nxs generate --dry-run` holds no link off either, and its line says a run would.

A link's head is seeded as `hardware.yaml` records it. An NXS Pod that holds the cam personality of another head adds a line under its link, `link A: the NXS Pod runs framos,imx335, the port runs the head as framos,imx900; seeding framos,imx900`. The NXS Pod takes the head's personality at the next `compose`.

`generate` holds every camera bus from its probe to its last trial, so no bring-up of `nxsd` lands between its reads. It waits up to 20 s for a hold `nxsd` keeps, and `nxsd` waits for its hold in turn. Past the wait it exits with `nxsd (pid 9590) holds every camera bus (<port>) — wait for it`.

An NXS Pod's camera door serves the verdict of its personality's probe, and the NXS Pod's personality names its head only while that probe agrees. `generate` does not name a head the door's personality disowns, `mismatch`, and the camera keeps its declared type.

A camera seeded on a presence probe carries `# unverified: the personality cannot identify its head` on its `type` line. Such a node is a guess to check against the head before `nxs compose`.

Beside a running `nxsd`, `generate` asks it which ports it brings up before it scans. While one is bringing up, the report's first line names it, `cam0: nxsd is bringing the port up, waiting for its verdict`, and `generate` waits up to 20 s for it. A port that runs is read as it runs, with no window opened. Its running link's NXS Pod stays at its alias, and its camera node streams on. While `nxsd` defers the port beside a GStreamer pipeline, `generate` refuses at once in the pipeline's line, exit 1. A port `nxsd` refused waits out the scan behind the bus hold, and `nxsd` takes it back after.

A declared link the scan finds not locked is seeded with its declared head and the unverified comment. The line of such a link reads `cam1/B: the link did not lock again after its head reset and join; the declared head is seeded unverified`.

The report keeps the NXS Hub's line of the link, `B: link not locked`. A link no declaration names reads `link not locked, nothing behind it`.

A compose that declares one link runs the NXS Hub in single-link mode, which turns the other link's PHY off. On a port that does not run, `generate` holds the declared link off, which opens the dark one. It then names that link's serializer and reads its rider where it straps, and gives the links back as it found them. The report reads `cam1/B: the NXS Hub runs the link off; the scan read it with the other links held off`. A kept declaration then names what answers there under `answers and is not declared`. On a port `nxsd` runs the line ends `nxs down cam1, then nxs generate`, and no link is held off.

A head no candidate names keeps its declared head with the same comment, after `cam1/B: no shipped cam personality names the head; declare it`.

An NXS Pod whose Click's type does not read over I²C gets no click node, and a line says why. An NXS Pod on a bare bus that runs nothing is named by trial. Every personality the tool knows is uploaded in turn. The trial passes over a Click installed as its `.nxs` alone, which is declared by its name. The one whose sensor answers stays running from RAM and seeds a click node on that NXS Pod. An NXS Pod that holds a cam personality is a camera NXS Pod and gets no trial, `i2c /dev/i2c-cam0@0x32: holds the cam personality framos,imx335; no click personality is tried`.

An NXS Pod behind an NXS Hub's link is seeded with the personality it reports running. An NXS Pod found on a CAN bus is seeded with the node id it answers at, `can_node_id`. An NXS Pod that runs no personality the tool knows, an NXS Pod that runs none included, is seeded with no click node. Its socket is then declared empty. The first `compose` erases the personality its socket holds, whether or not this host's store holds it. To keep such a personality, install it and connect its click node to the socket before that `compose`.

So the seed names what an NXS Pod holds, whichever Click and camera are plugged in. A new NXS Pod holds the click personality it left the factory with, and no cam personality. Compare the file with the hardware before the first `compose`. Set the click node's `type` to the Click in the socket, or delete the node with its connections. Add a camera as a node of its own, `camera-cam0-a` with the type `framos,imx900`, and connect its `csi` to `nxs-pod-cam0-a.head`.

The head follows the same law. A seed whose scan named no head declares the head empty. The first `compose` then erases the cam personality its socket holds.

`--dry-run` scans and reports without writing, an NXS Pod's store included. It tries no head and no silent NXS Pod, since a trial uploads a personality and joins the link. Each head a run would try is named on its line, `cam0/A: the head is not its personality's (its probe mismatched); a run tries the shipped cam personalities`. A declared link that is down has its line too, `cam0/A: the link is down; a run locks it again by its declared head's reset and join, and tries the shipped cam personalities only where that names nothing`.

`hardware.yaml` holds what answered. An NXS Hub that the carrier defaults or the platform name is reported when it does not answer. It is left out of the file. The report reads `cam0: the NXS Hub does not answer`, with what to check under it. `--json` prints the scan as data, each root with its nodes and each node with whether it answered. Each line of the report is a finding, and the document says whether the file was written.

`nxs describe <type>` prints what a node of a type offers a declaration. It names the product, the ports with their types and directions, the identity pins it takes, and the parameters with the values each admits. A type is a host package, a deserializer's or serializer's compatible, an NXS device's type, `nxs-pod` or `nxs-module`, a cam personality or a click personality:

```sh
nxs describe maxim,max96792a
```

```
maxim,max96792a: NXS Hub
  port gmsl.A: gmsl input (rate in gmsl_a_rate)
  port gmsl.B: gmsl input (rate in gmsl_b_rate)
  connector csi
    port csi.csi: csi output (lanes in csi_lanes, rate in csi_rate, clock in csi_clock, embedded in csi_embedded, pclk in csi_pclk)
    port csi.i2c: i2c input
    port csi.reset: gpio input
  connector mezz
    port mezz.csi: csi output (lanes in mezz_lanes, rate in mezz_rate, clock in mezz_clock, embedded in mezz_embedded, pclk in mezz_pclk)
    port mezz.i2c: i2c input
    port mezz.reset: gpio input
    port mezz.trigger: gpio input
  port trigger: gpio input
  pin address
  parameter sync_source: free, fsync, external, default free (run)
  parameter sync_fps: free run: each camera runs at its own rate (run)
  parameter gain: 0..72 dB, default 0 (run)
  parameter exposure: 0..1000000 us, default 0 (run)
  parameter link_a_power: off, on, default on (run)
  parameter link_b_power: off, on, default on (run)
  parameter csi_lanes: 1, 2, 4, default 4 (run)
  parameter mezz_lanes: 2, 4, default 2 (run)
  parameter mezz_streams: auto, A, B, both, default auto (run)
  parameter mezz_copy: off, on, default off (run)
  parameter csi_rate: 100..2400 Mbps, default 2400 (run)
  parameter mezz_rate: 100..2400 Mbps, default 2400 (run)
  parameter link_a_address: 68, default 68 (run)
  parameter link_b_address: 70, default 70 (run)
  parameter gmsl_a_rate: 12 Gbps, default 12 (run)
  parameter gmsl_b_rate: 12 Gbps, default 12 (run)
  parameter csi_clock: continuous, default continuous (run)
  parameter csi_embedded: 2, default 2 (run)
  parameter csi_pclk: 12000 MHz, default 12000 (run)
  parameter mezz_clock: continuous, default continuous (run)
  parameter mezz_embedded: 2, default 2 (run)
  parameter mezz_pclk: 12000 MHz, default 12000 (run)
```

The serializer of each link describes itself the same way, from its image in the NXS Hub's node package:

```sh
nxs describe maxim,max96793
```

```
maxim,max96793
  connector csi
    port csi.csi: csi input (lanes in csi_lanes, data_type in csi_data_type)
    port csi.i2c: i2c output
    port csi.trigger: gpio output
  port gmsl: gmsl output (rate in gmsl_rate)
  parameter address: 8..119, default 66 (run)
  parameter gmsl_rate: 12 Gbps, default 12 (run)
  parameter csi_lanes: 2, 4, default 4 (run)
  parameter csi_data_type: RAW10, RAW12, default RAW10 (run)
```

An NXS Hub's ports are the ones its program's `PORTS` record declares. A host package's come from the host image it compiles. Each camera connector is a connector whose members are a CSI input, an I²C bus and a reset line.

A connector states each attribute in a parameter. `<connector>_lanes` offers the lanes it carries, and `<connector>_rate` the lane rate its receiver takes, up to its ceiling. `<connector>_vcs` names the virtual channels it captures. `<connector>_formats` counts the formats its receiver takes at once, a format being a data type and a size. `<connector>_isp_sizes` lists the sizes the host's ISP takes a colour link at.

`<connector>_data_type` lists the CSI-2 data types the host's frame library takes, 43 for RAW10. `<connector>_frame_gap` states the longest gap in µs the host's capture stack takes after a frame's readout. A connector's parameter `<connector>_driver` names the NXS Hub's driver, `nxs` or `kernel`, and is no attribute.

A host also offers each bus by its device's name where its host package states the pattern, a serial port with its `<port>_baud` parameter. A Jetson offers `i2c-*`, `can*`, `ttyTHS*` and `usb-*`, and a generic Linux host `i2c-*`, `can*` and `tty*`. A SiMa Modalix offers no bus by its device's name.

A cam personality's parameters are the ones its camera door serves, and its `mode` parameter names its modes. Its `fps` parameter offers the rates its default mode runs free at, by its law family's rate laws.

`--json` emits the read-only view an editor of the declaration renders a node from, the `type` definition of the shipped `surface` schema. A type that names no installed host package, NXS Hub or personality is refused, with `nxs describe nxs-pod (an NXS Pod)` among the types it offers.

`nxs generate --freeze` adopts the live values of each NXS Pod's Click into an existing declaration (§5.5). Plain `nxs generate` seeds the file when there is none. `run identify` lights each NXS Pod's LED (§4.7) to map names to physical boxes.

`nxs generate` writes one form, as a seed and as a freeze. The file states its `nodes` by name and its `connections`, and it carries no `api` line. A node has a `type` and its `parameters`. A connection is keyed by the port that feeds, `<node>.<port>`, and lists the ports it feeds. An empty `suite:`, `connections:` or `parameters:` reads as none. `nxs compose`, `nxs describe` and `nxsd` judge the file by one check, so `nxsd` runs every generation `compose` builds.

This declaration has an NXS Hub on `cam0` with an NXS Pod on link A and a bare head on link B, under frame sync. Each link's serializer is a node between the NXS Pod or the head and the link. It also has an NXS Pod on a bus and on CAN, and an NXS Pod on CAN alone:

```yaml
nxs: "1.4"
nodes:
  host:
    type: jetson
  nxs-hub-cam0:
    type: 'maxim,max96792a'
    parameters: {csi_lanes: 2, sync_source: fsync}
  imu-a:
    type: nxs-pod
    parameters: {alias: 0x32, door: 0x33}
  ser-cam0-a: {type: 'maxim,max96793'}
  camera-cam0-a:
    type: 'framos,imx900'
    parameters: {mode: mode6_1920x1080_raw10}
  camera-cam0-b:
    type: 'framos,imx900'
    parameters: {mode: mode6_1920x1080_raw10}
  ser-cam0-b: {type: 'maxim,max96793'}
  click-imu-a: {type: iam20680}
  imu-mast:
    type: nxs-pod
    parameters:
      serial: "2f004b0032510f0011223344"
      firmware: "1.0.0"
      can_node_id: 125
      decimation: 1
      decim.temp: 25
  click-imu-mast:
    type: iam20680
    parameters: {sample_rate: 250, accel_fs: 8, orientation: YAW_90}
  fl-knee:
    type: nxs-pod
    parameters: {can_node_id: 10}
  click-fl-knee:
    type: iam20680
    parameters: {sample_rate: 250}
connections:
  nxs-hub-cam0.csi: [host.cam0]
  imu-a.ser: [ser-cam0-a.csi]
  ser-cam0-a.gmsl: [nxs-hub-cam0.gmsl.A]
  camera-cam0-a.csi: [imu-a.head]
  camera-cam0-b.csi: [ser-cam0-b.csi]
  ser-cam0-b.gmsl: [nxs-hub-cam0.gmsl.B]
  click-imu-a.mikrobus: [imu-a.mikrobus]
  host.i2c-9: [imu-mast.ser.i2c]
  host.can1: [imu-mast.can]
  click-imu-mast.mikrobus: [imu-mast.mikrobus]
  host.can0: [fl-knee.can]
  click-fl-knee.mikrobus: [fl-knee.mikrobus]
```

A node's `type` names what it is, and the type's description gives its ports and its parameters. The type is the host package, `jetson` on a Jetson, `modalix` on a SiMa.ai Modalix and `linux` on a Linux host no other package claims. It is an NXS Hub's deserializer compatible, or an NXS Pod type: `nxs-pod` for an NXS Pod, `nxs-module` for a bare NXS Module. For a camera it is the sensor's compatible, for a click a click personality's name, and for an NXS Module its module personality's name. A Cyphal device's type is the name its `GetInfo` serves (§5.13).

A type nothing installed describes is refused at load. Where the release kept here carries a node of the type, or none is kept, `nxs install <slug>` and `nxs describe <type>` lead the lines under it. The line `nxs install <directory>` names the `nxs-generate-personality` skill, which writes the sensor's personality from its datasheet. Where the kept release carries none, the lines are the ones `nxs compose` prints for the type:

```
/etc/aliensense/suite.yaml.nodes.camera-cam0-b.type: 'sony,imx219' names no host package, NXS Hub, NXS Pod, NXS Module or personality installed here
```

A node carries no kind, and its role follows from its ports and its connections. A host node offers its buses by their device's name. The tool acts as the host node typed as this host's package, and where two are, the one whose `serial` pin this host's board serves. Two host nodes that both name this host are refused. Another host node, or an NXS Module that masters a bus, is another owner. This host brings up no port and converges no NXS Pod that owner reaches.

A rig with no host node is hostless, and this host derives no port and no NXS Pod of its own from it. An NXS Module that owns an NXS Hub's bus runs such a rig, and `nxs compose` reaches it over the connection its command line names (§5.12). `up`, `compose` and `describe` refuse a host node typed with another host's package. The refusal reads `<path>.nodes.host.type: modalix is the package of another host, and this host runs jetson`, with the one change, `nodes.host.type: jetson`, under it. A node's name takes letters, digits, `-` and `_`, and no dot.

Each block has its ports, and each port its type and its direction. A device names a port by the connection it carries, a host by its connector. A connector stands for one cable or board connector, and its members are the lines it carries.

A connector takes the name of the board's own connector, and its members give the direction. Every connector that carries a CSI-2 link is `csi` on its own board. The mezzanine between an NXS Hub and an NXS Module is `mezz` on both ends. A host names its camera connectors `cam<N>`. An input takes one source unless its block takes many, an output feeds ports, and the ports on a bus are peers. A node's `parameters` are its block's parameters in their display form, with its identity pins:

| Block | Ports | Parameters |
|---|---|---|
| host | `cam<N>`, a camera connector. Its members are `cam<N>.csi`, a csi input, `cam<N>.i2c`, the connector's I²C bus, an i2c output, and `cam<N>.reset`, a gpio output. The frames outputs `cam<N>.frames.A` and `cam<N>.frames.B`, one per camera link, and `cam<N>.frames` for a camera on the connector itself. Each bus its package offers by its device's name: `i2c-<N>` an i2c output, `can<N>` a cyphal-can bus, `tty<name>` or a `/dev/serial/by-id/` name a cyphal-serial output | `<connector>_lanes`, `<connector>_rate`, `<connector>_vcs` and `<connector>_driver` per connector, and where the receiver takes one format, `<connector>_formats`. `<connector>_isp_sizes` where the ISP takes listed sizes, `<connector>_data_type` where the frame library takes listed data types. A serial port's rate, `<port>_baud`, 460800 unless stated. The pin `serial`, the serial number the host's board serves |
| NXS Hub | `gmsl.A` and `gmsl.B`, gmsl inputs. The connector `csi`, to the host's camera connector, with `csi.csi` a csi output, `csi.i2c` the control bus, an input, and `csi.reset` a gpio input. The connector `mezz`, the mezzanine to an NXS Module, with `mezz.csi` a csi output, `mezz.i2c` an i2c input, and `mezz.reset` and `mezz.trigger` gpio inputs. `trigger`, a gpio input, the microblade's door to the trigger pin `mezz.trigger` also reaches | `sync_source`, `sync_fps`, `gain`, `exposure`, `link_a_power`, `link_b_power`, `csi_lanes`, `csi_rate`, `mezz_lanes`, `mezz_rate`, `mezz_streams` and `mezz_copy`. `link_a_address` and `link_b_address`, the addresses its links' serializers take, and `gmsl_a_rate` and `gmsl_b_rate`. The pin `address`, 0x6A unless stated |
| serializer | The connector `csi`, which an NXS Pod or a head joins, with `csi.csi` a csi input, `csi.i2c` an i2c output and `csi.trigger` a gpio output. `gmsl`, a gmsl output | `gmsl_rate`, `csi_lanes` and `csi_data_type`. `address`, the address the graph gives it, the NXS Hub's `link_a_address` or `link_b_address` through the connection. No declaration sets it |
| NXS Pod | The connector `ser`, to its serializer, with `ser.csi` a csi output, `ser.i2c` an i2c input and `ser.trigger` a gpio input. The connector `head`, its camera-head socket, with `head.csi` a csi input, `head.i2c` an i2c output, and `head.reset` and `head.trigger` gpio outputs. `mikrobus`, the socket's bus. `samples`, a records output of its Click's samples. `serial`, an input. `can`, a bus | the NXS Pod's own parameters by name, such as `decimation`, `decim.temp` and `can_node_id`. Behind a link, `alias` and `door`. The pins `address`, `serial` and `firmware` |
| camera | The connector `csi`, with `csi.csi` a csi output, `csi.i2c` an i2c input, and `csi.reset` and `csi.trigger` gpio inputs. The value ports of the camera, and `exposure_in`, the records input one driver feeds | `mode` and `fps`. On a connector without an NXS Hub, `gain` and `exposure` too. The pins `address` and `chromacity`. Behind an NXS Hub the pin `required` (§5.11), and for a bare head the pin `host_address`, the address the host reaches it at |
| click | `mikrobus`, a click output | the personality's parameters, such as `sample_rate: 200` or `orientation: YAW_90` |
| NXS Module | The connector `mezz`, the mezzanine to the NXS Hub's `mezz`, with `mezz.csi` a csi input, `mezz.i2c` an i2c bus, and `mezz.reset` and `mezz.trigger` gpio outputs. Joined to the NXS Hub's `mezz.i2c`, its `mezz.i2c` masters the NXS Hub's bus. Under a host that owns the NXS Hub, the host's bus feeds it and the NXS Module is an NXS Pod on that bus. `serial`, an input. `can`, a cyphal-can bus. `usb`, an output. A module personality declares its own | a module personality's parameters. On `nxs-module` its own parameters by name. The pins `address`, `serial` and `firmware` |
| Cyphal device | `can`, a cyphal-can bus, or `serial`, an input. A cyphal-can input per subject it takes | its registers that fit a parameter, by name. The pins `node_id` and `serial` (§5.13) |
| encoder | `frames`, a frames input. `encoded`, a frames output | `codec`, `auto`, `jpeg` or `h264`. `bitrate` in kbit/s, and `jpeg_quality` from 1 to 100 |
| ros2 | `frames`, a frames input, and `records`, a records input. Each takes many sources | `topic_base`, `nxs` |

A parameter with named values takes a name, `sync_source: fsync`, and a range parameter its number in its unit, `gain: 12` in dB. A value outside a parameter's range is refused at load with the nearest values, as `<path>.nodes.nxs-hub-cam0.parameters.gain: gain 80 dB is not offered: 0..72 dB`. A value the parameter takes that the rig does not offer at its place is a finding of `nxs describe`. A rate the trigger laws leave out is one, and so is an NXS Hub gain off the steps every camera on its links takes. An NXS Pod's own parameters are read from it, so each holds a number until `compose` or `describe` judges it where the NXS Pod answers. `nxs describe <type>` prints every parameter with the values it admits.

A port connects only to a port of its type. A camera's csi output carries one sensor's stream, and an NXS Hub's carries several, each with its own attributes. A sensor's stream also feeds a host's csi input, so a head's `csi` connector plugs into a camera connector. A head or an NXS Pod reaches a link through the link's serializer. An NXS Pod's `ser` joined straight to a link is refused, with the lines that mend it:

```
/etc/aliensense/suite.yaml.connections.nxs-pod-cam0-a.ser[0]: nxs-pod-cam0-a.ser carries a head output, and nxs-hub-cam0.gmsl.A is a link, which takes a gmsl source: a head reaches a link through the block that feeds it, a serializer node
  - nxs generate (writes the serializer node of each link)
  - nodes.ser-cam0-a: {type: "maxim,max96793"}
  - connections.nxs-pod-cam0-a.ser: [ser-cam0-a.csi]
  - connections.ser-cam0-a.gmsl: [nxs-hub-cam0.gmsl.A]
```

Two ports that meet solve what both name. A value the declaration pins on one end stands where the other end takes it, and an unpinned one takes the largest value both take. An NXS Hub's `csi.csi` therefore runs the most lanes the connector carries, at the lower of the two rate ceilings. The load refuses a pin the other end does not take with the arithmetic, `nxs-hub-cam0.csi.csi does not feed host.cam0.csi: lanes: nxs-hub-cam0.csi_lanes 4 into host.cam0_lanes, which takes 2`, and names the value both take.

A port type names its limit attributes: the lanes and the lane rate of a `csi` port, the rate of a `gmsl` port. A source that states one feeds no input whose block states no parameter for it. `nxs compose` refuses the connection and names `nxs describe <type>`.

A camera on a connector's own lanes states no lane count, and its mode drives one. With `<connector>_lanes` unpinned, the connector takes the lanes the camera's mode drives, where its row takes that count. A Jetson's `cam1` takes 2 or 4 lanes, so a 2-lane mode runs it at 2 with no pin. A pinned count stands, and a mode that drives another is refused, `sony,imx477 mode_2028x1080 drives 2 lanes and the port receives 4`.

A port whose camera links outnumber the connector's `<connector>_vcs` is refused. An input takes one source, but for the `ros2` node's two inputs. An output feeds one port unless its type is a bus, `i2c` or `cyphal-can`, or `frames`. A connector takes one line. A member line that repeats a line its cable carries is refused, naming the cable. The load refuses a connection that breaks a law, naming the connection and the fact.

A port whose camera links run more formats than its `<connector>_formats` is refused at `nxs compose` and its dry run, naming two links and their formats. A SiMa Modalix states 1, so its two links run one size. A Jetson states no such row.

A colour link at a size the connector's `<connector>_isp_sizes` does not list is refused at `nxs compose`. The dry run refuses it too, naming the size and the row's sizes. A SiMa Modalix lists 1920x1080, 2048x1080 and 2432x2048, so a colour IMX900 runs 1920x1080 there. A monochrome link takes any size.

A link at a data type that `<connector>_data_type` does not list is refused at `nxs compose` and its dry run. The refusal names both data types. A SiMa Modalix lists RAW10 alone, so an IMX900 runs a RAW10 mode there, colour or monochrome. A Jetson states no such row.

A link whose rate leaves a longer gap after its frame's readout than `<connector>_frame_gap` is refused at `nxs compose`, its dry run and `nxs up`. A `set` of `fps`, `sync_fps` or `mode` is refused before it writes, and under a frame sync the pulse's rate is judged. A Jetson states 44600 µs, since past it the capture stack loses the first 1.05 ms of every frame. The refusal names the gap, the readout of V\_TR lines and the lowest rate the link takes whole. That is 17.38 fps for a 1080p pair on one NXS Hub and 19.68 fps for a lone 1080p camera on four lanes. A SiMa Modalix states no such row.

An NXS Pod's click socket takes one click node, since its `CLICK` socket holds one personality. A declaration that connects a second one brings its camera ports up. `nxs compose` then fails that NXS Pod alone, naming both nodes, and ends 1. A socket no click node feeds is empty, and `compose` empties the NXS Pod's `CLICK` socket to match (§5.6).

The one node that feeds an NXS Hub's `csi.i2c` or `mezz.i2c` input owns the NXS Hub's bus. A declaration that feeds both is refused, naming both nodes. With `nxs-hub-cam0.csi: [host.cam0]` the host's `cam0.i2c` feeds `nxs-hub-cam0.csi.i2c`, so this host owns it and runs the NXS Hub. The host's parameter `cam0_driver: kernel` leaves the NXS Hub to a vendor kernel stack, which nxs reads and does not write. The parameter applies only where an NXS Hub feeds the connector.

An NXS Hub's control bus is its connector's, so `host.cam1.i2c` feeds only the NXS Hub on `cam1`. A carrier whose rules give the connector another bus declares the members apart. It joins `nxs-hub-cam0.csi.csi: [host.cam0.csi]` and connects the NXS Hub to that I²C adapter, `host.i2c-7: [nxs-hub-cam0.csi.i2c]`.

With an NXS Module's `mezz` connector joined to the NXS Hub's `mezz` connector, that NXS Module owns the bus and this host is passive (§5.11). This host then takes the NXS Hub's stream by a member line, `nxs-hub-cam0.csi.csi: [host.cam0.csi]`, and its `cam0.i2c` stays unconnected.

This host may own the NXS Hub and also reach an NXS Module on the NXS Hub's bus, as `host.cam0.i2c: [n6.mezz.i2c]` beside `nxs-hub-cam0.csi: [host.cam0]`. That NXS Module is then an NXS Pod on that bus, and `nxs-hub-cam0.mezz.csi: [n6.mezz.csi]` gives it the NXS Hub's second output. `compose` converges it as an NXS Pod (§5.6). It uploads the personality the node's type names, commits its parameters, flashes the firmware its node pins and pushes the model the personality names.

The node types derive what a declaration leaves out. Each link's serializer is a node, `ser-<port>-<link>` as `nxs generate` names it, such as `ser-cam0-a`. An NXS Pod behind a link states its two host addresses, `alias` for its NXS Pod door and `door` for its camera door. They follow the link's letter, `0x32` and `0x33` on link A, `0x34` and `0x35` on link B. The window and the virtual channel follow the NXS Hub personality's program, link A on channel 1 and link B on channel 0. No parameter states them, so a declaration cannot depart from them.

An NXS Pod on a host bus answers at `0x30` unless its `address` pin states another. An NXS Pod on a Cyphal/CAN bus names its node id, `can_node_id`, and the load refuses one that does not with `an NXS Pod on a Cyphal/CAN bus names its node id`.

The connections `generate` found are in `hardware.yaml`, and neither the seed nor a save copies it into the declaration.

A camera connector names no bus: it takes the host's bus for its name, the stable udev alias `nxs install` writes (§3.2). Its lanes are the host's parameter `<connector>_lanes`. A Jetson takes 2 on `cam0` and 2 or 4 on `cam1`, and a Modalix 2 on both. Its lane rate takes up to 2400 Mbps on a Jetson and 1200 on a Modalix (`<connector>_rate`). `generate` connects an NXS Hub to the I²C adapter it scanned only where the host's rules give the connector another bus.

Leave the lanes parameters out to follow the booted overlay, or the connector's own lane count on a port that booted no table. A declared count other than the booted one is a boot-table gap: `nxs compose` installs the declared count's table and asks for the reboot.

A parameter left at its default stays implicit. A camera node declared with its type alone runs the mode and the rate the laws pick for it. A declared value stays written through a freeze. A freeze keeps the names the file gives its nodes and the comments of what did not move. It keeps every node and connection the writer does not model, such as an NXS Module or an NXS Hub's `mezz` connector.

An NXS Pod's connections into its ports are the ways the host reaches it. Its `ser` connector into its link's serializer or a camera connector is its camera chain. The host's buses into its `ser.i2c`, `can` and `serial` ports are the others, each named for its device: `host.i2c-9`, `host.can0`, `host.ttyTHS1` on a Jetson. The host offers every name its host package's patterns match, plugged in or not, and `nxs describe` says whether the device answers. A firmware pin is per NXS Pod, so each NXS Pod states its own `firmware`. Unknown keys and malformed values are rejected with the YAML path named.

The unboxing kit is an NXS Hub on `cam0` with one NXS Pod on link A, a Click on the NXS Pod and no camera. The `ros2` node publishes the Click's samples:

```yaml
nxs: "1.4"
nodes:
  host: {type: jetson}
  nxs-hub-cam0:
    type: 'maxim,max96792a'
    parameters: {csi_lanes: 2}
  nxs-pod-cam0-a:
    type: nxs-pod
    parameters: {alias: 0x32, door: 0x33}
  ser-cam0-a: {type: 'maxim,max96793'}
  click-nxs-pod-cam0-a: {type: fxos8700}
  ros2: {type: ros2}
connections:
  nxs-hub-cam0.csi: [host.cam0]
  nxs-pod-cam0-a.ser: [ser-cam0-a.csi]
  ser-cam0-a.gmsl: [nxs-hub-cam0.gmsl.A]
  click-nxs-pod-cam0-a.mikrobus: [nxs-pod-cam0-a.mikrobus]
  nxs-pod-cam0-a.samples: [ros2.records]
```

The dashboard pair is two IMX900 NXS Pods under frame sync, each NXS Pod with a Click:

```yaml
nxs: "1.4"
nodes:
  host: {type: jetson}
  nxs-hub-cam0:
    type: 'maxim,max96792a'
    parameters: {csi_lanes: 2, sync_source: fsync}
  nxs-pod-cam0-a:
    type: nxs-pod
    parameters: {alias: 0x32, door: 0x33}
  ser-cam0-a: {type: 'maxim,max96793'}
  nxs-pod-cam0-b:
    type: nxs-pod
    parameters: {alias: 0x34, door: 0x35}
  ser-cam0-b: {type: 'maxim,max96793'}
  camera-cam0-a:
    type: 'framos,imx900'
    parameters: {mode: mode6_1920x1080_raw10}
  camera-cam0-b:
    type: 'framos,imx900'
    parameters: {mode: mode6_1920x1080_raw10}
  click-nxs-pod-cam0-a:
    type: iam20680
    parameters: {sample_rate: 100}
  click-nxs-pod-cam0-b: {type: ms5611}
connections:
  nxs-hub-cam0.csi: [host.cam0]
  nxs-pod-cam0-a.ser: [ser-cam0-a.csi]
  ser-cam0-a.gmsl: [nxs-hub-cam0.gmsl.A]
  nxs-pod-cam0-b.ser: [ser-cam0-b.csi]
  ser-cam0-b.gmsl: [nxs-hub-cam0.gmsl.B]
  camera-cam0-a.csi: [nxs-pod-cam0-a.head]
  camera-cam0-b.csi: [nxs-pod-cam0-b.head]
  click-nxs-pod-cam0-a.mikrobus: [nxs-pod-cam0-a.mikrobus]
  click-nxs-pod-cam0-b.mikrobus: [nxs-pod-cam0-b.mikrobus]
  camera-cam0-a.gain: [camera-cam0-b.gain_in]
```

The last connection is a value connection, which gives the pair one gain. Camera A's `gain` value port feeds camera B's `gain_in`, and `nxsd` copies it every frame while the port runs frame sync.

`nxs generate` does not write this connection, so add the line to each synced pair of one kind with an NXS Pod on each link. Without it each camera runs its own gain, and no command says so. A pair with a camera that has no NXS Pod runs no shared gain. `nxs compose` says so in one line, and each camera runs its own auto exposure. For one gain on such a pair declare the NXS Hub's `gain`, which locks both cameras.

**The topics.** A process that serves a link's frames or an NXS Pod's samples runs only where a stream connection is drawn to it. The host offers each camera link's frames as an output of its connector, `cam0.frames.A` for link A of the NXS Hub on `cam0`. A camera on the connector itself, with no NXS Hub, offers `cam0.frames`. An NXS Pod offers its Click's samples as its output `samples`. The `ros2` node publishes what is drawn into it, and an `encoder` node encodes a link's frames. These lines draw the dashboard pair's topics:

```yaml
nodes:
  ros2: {type: ros2}
  enc-cam0-a: {type: encoder, parameters: {codec: jpeg}}
  enc-cam0-b: {type: encoder, parameters: {codec: jpeg}}
connections:
  host.cam0.frames.A: [ros2.frames, enc-cam0-a.frames]
  host.cam0.frames.B: [ros2.frames, enc-cam0-b.frames]
  enc-cam0-a.encoded: [ros2.frames]
  enc-cam0-b.encoded: [ros2.frames]
  nxs-pod-cam0-a.samples: [ros2.records]
  nxs-pod-cam0-b.samples: [ros2.records]
```

Each stream connection into `ros2` runs one process with its topics. A link drawn into `ros2.frames` runs the link's camera node, which publishes `/nxs/cam0/A/image_raw` and `camera_info` (§5.10). An encoder's output drawn there runs an encoded node in the namespace of the link it encodes. It publishes `image_raw/compressed` for JPEG and `image_raw/h264` for H.264. The `samples` of an NXS Pod that a camera port reaches, drawn into `ros2.records`, run that NXS Pod's sample bridge. A connection left out runs no process and gives no topic, so a declaration that draws nothing composes with no topic.

`ros2.frames` and `ros2.records` each take many sources, and a frames output feeds many inputs. Draw the `ros2` node once. Its parameter `topic_base` names the topics' first namespace, `nxs`, the one value it takes. An encoder's `codec` is `auto` by default, the host's first hardware encoder that takes the link's session. `bitrate` sets the H.264 rate in kbit/s, 0 for an eighth of a bit a pixel. `jpeg_quality` sets the JPEG quality, 85 by default.

`samples` drawn from an NXS Pod whose `mikrobus` socket holds no Click is refused, naming the socket:

```
/etc/aliensense/suite.yaml.connections.nxs-pod-cam0-a.samples: nxs-pod-cam0-a.mikrobus holds no Click, and nxs-pod-cam0-a.samples carries its Click's samples
```

`nxs compose` records the processes the connections draw, and `nxsd` starts each one while the link or the NXS Pod it reads is up. With `nxsd` stopped, a bring-up starts none of them and names them in one line, `<port>: <processes> need nxsd: sudo systemctl start nxsd`.

**Subsystems.** A subsystem is a node type that stands for a group of nodes, such as an NXS Hub and an NXS Module in one housing. Its node package carries its drawing in place of a block. A wheel-built node package holds the drawing as `<type>.nxs`, which the build makes from the author's `subsystem.yaml`, and a source checkout holds the `subsystem.yaml`. The file's body holds the inner nodes, each a `type` with its `parameters`, and their connections as a declaration writes them. Under `ports` it maps each port it shows outward to one inner end, which gives the port its type and direction. Under `parameters` it maps each parameter it shows outward to one inner row:

```yaml
nxs: "1.4"
type: acme,camera-box
summary: An NXS Hub and an NXS Module in one housing.
nodes:
  hub: {type: "maxim,max96792a"}
  module: {type: nxs-module}
connections:
  hub.mezz: [module.mezz]
ports:
  gmsl.A: hub.gmsl.A
  gmsl.B: hub.gmsl.B
  csi: hub.csi
parameters:
  sync_source: hub.sync_source
```

A declaration names a subsystem in one node, `box: {type: acme,camera-box, parameters: {sync_source: fsync}}`. Its connections name the ports the subsystem shows, as `ser-cam0-a.gmsl: [box.gmsl.A]`. The tool replaces the node with its body before anything reads the graph. Each inner node takes the name `<node>-<inner>`, so `box` gives `box-hub` and `box-module`. The solver and the graph image see the inner nodes alone. So a declaration with the subsystem composes to the images of the same declaration written out in full.

A connection from outside names the subsystem node and a port it shows, `box.<port>`. An end that names a port left off its `ports` list is refused, and so is an end that names an inner node directly. A port left off the list takes no connection from outside. The line names the ports it shows, as `/etc/aliensense/suite.yaml.connections.box.mezz: box.mezz: an acme,camera-box shows the ports gmsl.A, gmsl.B and csi`. A parameter left off its `parameters` list is refused the same way, naming the parameters it shows. A subsystem that shows no port or no parameter says so in that line, as `an acme,camera-box shows no parameters`.

An inner name past 31 characters is refused with both numbers, since a node's name in a graph image holds 31. Two nodes that end with one name are refused, naming where each comes from. A body that holds a subsystem is refused, since a body holds plain nodes.

`nxs describe <type>` of a subsystem type prints its summary and each port it shows, with its type and the inner end. It also prints each parameter with the inner row it sets, and each inner node with its type. `nxs describe` lists a subsystem node as `subsystem box: acme,camera-box`, its inner nodes under it. `--graph` draws its inner nodes in one container, and `--json` lists it under `subsystems`. An action names an inner node by its full name, `box-hub`. Every action but `describe` refuses the subsystem's own name, in one line that names its inner nodes.

A custom sensor is an NXS Pod that runs a click personality of your own, here on `cam0`'s own bus with no NXS Hub. No camera port reaches it, so `nxsd` runs no sample bridge for it, and §5.10 shows how to serve it by hand:

```yaml
nxs: "1.4"
nodes:
  host: {type: jetson}
  nxs-pod-i2c-cam0-30: {type: nxs-pod}
  click-nxs-pod-i2c-cam0-30: {type: my_imu}
connections:
  host.cam0.i2c: [nxs-pod-i2c-cam0-30.ser.i2c]
  click-nxs-pod-i2c-cam0-30.mikrobus: [nxs-pod-i2c-cam0-30.mikrobus]
```

A custom camera is an NXS Pod whose head runs a cam personality of your own. Its link's frames feed the `ros2` node and a JPEG encoder:

```yaml
nxs: "1.4"
nodes:
  host: {type: jetson}
  nxs-hub-cam0:
    type: 'maxim,max96792a'
    parameters: {csi_lanes: 2}
  nxs-pod-cam0-a:
    type: nxs-pod
    parameters: {alias: 0x32, door: 0x33}
  ser-cam0-a: {type: 'maxim,max96793'}
  camera-cam0-a:
    type: 'acme,cam1'
    parameters: {mode: mode_full}
  ros2: {type: ros2}
  enc-cam0-a: {type: encoder, parameters: {codec: jpeg}}
connections:
  nxs-hub-cam0.csi: [host.cam0]
  nxs-pod-cam0-a.ser: [ser-cam0-a.csi]
  ser-cam0-a.gmsl: [nxs-hub-cam0.gmsl.A]
  camera-cam0-a.csi: [nxs-pod-cam0-a.head]
  host.cam0.frames.A: [ros2.frames, enc-cam0-a.frames]
  enc-cam0-a.encoded: [ros2.frames]
```

A camera on the connector itself joins its `csi` connector to the host's connector, with no NXS Hub and no NXS Pod between. The host offers its frames as `cam0.frames`, and `nxs generate --draw` names its encoder `enc-cam0`:

```yaml
nxs: "1.4"
nodes:
  host: {type: jetson}
  camera-cam0-a:
    type: 'acme,cam1'
    parameters: {mode: mode_full}
  ros2: {type: ros2}
  enc-cam0: {type: encoder, parameters: {codec: jpeg}}
connections:
  camera-cam0-a.csi: [host.cam0]
  host.cam0.frames: [ros2.frames, enc-cam0.frames]
  enc-cam0.encoded: [ros2.frames]
```

The host runs the camera's personality at the head's address, and the first `up` installs the port's own overlay before it stops for the reboot. A cam personality of your own for such a camera installs as for a camera behind the NXS Hub, with `nxs install ./<name>` (§4.1).

An NXS Module that runs the NXS Hub owns its bus, and this host takes the NXS Hub's stream on its connector's `csi` alone. Here the NXS Module `n6` runs the NXS Hub on `cam0` and takes the NXS Hub's second output:

```yaml
nxs: "1.4"
nodes:
  host: {type: jetson}
  n6: {type: nxs-module}
  nxs-hub-cam0:
    type: 'maxim,max96792a'
    parameters: {csi_lanes: 2}
  camera-cam0-a:
    type: 'framos,imx900'
  ser-cam0-a: {type: 'maxim,max96793'}
connections:
  nxs-hub-cam0.csi.csi: [host.cam0.csi]
  n6.mezz: [nxs-hub-cam0.mezz]
  camera-cam0-a.csi: [ser-cam0-a.csi]
  ser-cam0-a.gmsl: [nxs-hub-cam0.gmsl.A]
```

The host's overlay boots the link's channel as a passive node (§5.11). `nxs compose` installs that boot table, and neither `compose` nor `nxsd` brings the port up, since `n6` runs it. Where the command line names a connection to `n6`, `compose` hands the port to `n6` and prints `cam0: up on n6`. Without one it refuses with `cam0: its owner n6 runs on another machine`, with `  - nodes.n6.type` under it. `up`, `down` and `set` refuse the port with the same two lines.

An NXS Camera is declared the same way, a camera node whose type is an installed cam personality of the `native` family. It answers the camera door alone at `0x31` on a connector's own bus ([Interface Description §6.12](../nxs-host-interface/)). The host uploads it nothing and runs no program for it. `up` commits the stream off, the mode, the rate and the stream on, and `down` commits the stream off.

`generate` knows an NXS Camera by `MODULE_KIND` 3 and seeds it from the description its camera door serves. On an NXS Hub's link it reads the door at the link's camera alias, or at `0x31` on a link that answers alone. It connects the camera to the link's serializer with no NXS Pod. It prints `cam0/A: an NXS Camera v<bitstream>: camera door @0x31 id 0xc4 release 1.4.0, …`, the door's line after its place. `nxs describe cam0` names it by that description, `<compatible> v<bitstream> (camera door @0x31 …)`. On a mismatch it names the compatible the camera describes itself as, or the parameters that are not the declared camera's.

An NXS Camera also rides an NXS Hub's link with no NXS Pod, its `csi` connector joined to the link's serializer's, `connections.<camera>.csi: [<ser>.csi]`. Its camera door answers at the link's camera alias, `0x33` on link A and `0x35` on link B, as an NXS Pod's does. `up` maps that alias to the door the camera straps and commits on it as on a connector, with no step for an NXS Pod. The NXS Hub's laws judge it as any camera, so a head that takes no trigger runs alone and refuses frame sync.

The load refuses a `host_address` pin on an NXS Camera, `only a bare head behind an NXS Hub takes a host address, and an NXS Pod or an NXS Camera answers at its doors`. It also refuses an NXS Camera whose camera door alias an NXS Pod of the same NXS Hub holds. That refusal reads `<path>.nodes.<camera>: link B's camera door answers at 0x35, <nxs-pod>'s camera door, and two devices at one address merge`. The line under it asks for the address the NXS Pod straps.

A camera node's `mode` is a name from the cam personality's facts file, `mode6_1920x1080_raw10`, and the load refuses any other word, naming the modes. An earlier file's mode token, a geometry such as `1920x1080` or `2064x1552-raw12`, converts onto the one mode it names. A token that names no single mode is refused, with the modes under it. A 1.0 file whose port names `camera: {mode: 'WIDTHxHEIGHT@FPS'}` converts onto each camera node's `mode`. Its rate becomes each camera's `fps`, or under frame sync the NXS Hub's `sync_fps`.

A camera's `fps`, in frames per second, sets the sensor's frame length, and the capture stack runs at the same rate. Under frame sync the rate is the NXS Hub's frame-sync generator's, the NXS Hub's `sync_fps` in frames per second. The NXS Hub's `sync_source` is `free`, the default, or `fsync`, and any other word is refused at load. Free-running links may differ. Under frame sync no camera declares a rate, and `describe` names a declared one, `fps is not declared: under frame sync the NXS Hub sets the rate`, with `drop the key` under it. In free run the NXS Hub's `sync_fps` is not declared alike.

Under frame sync the NXS Hub's `sync_fps` is not declared either where the trigger laws run the port's modes at no rate. `describe` then names the law at the NXS Hub's `sync_source`. A port whose sensors take no trigger reads `no sensor on this port takes the NXS Hub's trigger: imx335: XVS slave through the head not proven — free-runs`. A RAW12 pair reads `a pair runs the doubled RAW10 pixel path, so 2064x1552 RAW12 runs alone on the port`, naming RAW10 for a pair and one camera for RAW12.

A camera node with no declared mode runs the highest-resolution mode its port admits, and `nxs describe` judges it there. That mode is 2064x1552 RAW12 for one IMX900 on two lanes, and 1920x1080 for the pair, whose program carries RAW10. The 2064x1552 RAW10 mode runs a pair at full resolution when the declaration names it. A port that declares no rate runs at 30 fps, and so does a declared frame sync without a rate.

A rate runs from the kernel driver's minimum to the ceiling the sensor datasheet's recommended frame and the CSI lanes give at the port's line. That is up to 154.13 fps for one IMX900 at 1920x1080 on two lanes at 2400 Mbps, and up to 79.48 fps at 1200 Mbps. For the pair it is up to 77.17 fps at the deserializer datasheet's line.

On a Jetson `nxs describe` starts the range at the lowest rate the `<connector>_frame_gap` row takes whole, and names the row. That is 19.58 fps for the one IMX900 and 17.38 fps for the pair. A refusal of a rate and the rates a declaration is offered start there too. A synced rate is that floor or a whole rate of that range whose trigger frame ends inside the pulse period. A refused rate names the nearest of those rates the port takes.

On two CSI lanes at 2400 Mbps a Jetson runs the frame-synced 1920x1080 pair at 30 and 50 fps. On four, the default on `cam1`, it runs 60. One Jetson Orin Nano ran 60 on two lanes at 2400 Mbps too. Another rig delivered 58 on two lanes. The count at the bring-up judges your rig, and a rate it does not deliver is refused.

`up` and a `set` of `sync_source`, `sync_fps` or `mode` count two seconds of frames on each camera link they bring up or change. The count decides: a link more than 1 % off the asked rate is refused with the rate it delivered.

`nxs host run view` runs `nxssrc` on each camera link into the host package's sink chain, a window each, all at once (§4.11). While `nxsd` serves a link, its window attaches to the link's owner, so the daemon keeps the link. Without the daemon each window opens its link's capture session. On a plain Linux host a mono link's window shows its frames. A colour link's image there is `bayer_rggb8`, which `nxssrc` hands on in no form, so that window ends with `nxssrc`'s own line.

Ctrl-C ends each window, and the view exits 0. A window that ends with a status other than 0 is named in one line, `cam0/A: its window ended with status 1`, and the view exits 1. Where GStreamer finds no `nxssrc`, the view refuses before any window. The line names the `gstreamer` node, and `nxs install gstreamer` is its next step.

The rate a link delivered is the one a consumer gets over the count, each lost frame counted. They refuse a rate the rig does not deliver, naming the rate each link delivered and the whole rate at or under the lowest (`cam0: 60 fps asked, 58.1 delivered on A, 57.9 on B`). It never lies under the host's frame gap floor: a count under it names the floor, and a count at the floor names none.

A link whose capture stack numbered frames it never handed over names them, `(240 of 303 numbered frames)`. On a Jetson a frame the capture stack flags as cut short never goes out, so it counts among those numbers.

A link whose every frame came numbered names a long interval and the frame of the window it follows, `(one 115.1 ms interval after frame 12 of 34)`. The window is the frames after the count's first, so its frame 12 is the count's 13th. Several long intervals are counted and the first placed. `up` then leaves the links unknown, and `set` puts back the sync or the rate that ran before.

A frame sync paces the heads that take a trigger, and a head that takes none keeps free-running. A count such a port fails names no `sync_fps`. Under a declared frame sync the lines under it read `nodes.nxs-hub-cam0.parameters.sync_source: free` and `a head with a trigger input on link B (imx335: no trigger input declared)`. A `set` of `sync_source` names the head alone.

A pair runs the deserializer datasheet's line. The NXS Hub counts the status reads that found its line memory overflowed, and `nxs describe` prints the count as its `csi.overflow` value.

`set mode=<row>` moves a link to another row of the booted table through the chain `up` runs. `describe` names a row that differs from the declared one, `1032x776 RAW10 30.0 fps, declared 1920x1080 RAW10`. The port's other links come up at the rows and rates they run, and a frame sync you set by hand stays on. A sync that does not come back ends the set with exit 1 and the command that sets it again.

The row lasts through `nxs up <port>`, a restart of `nxsd` and a reboot. `nxs compose` returns every link to its declared row. A pair of rows the laws refuse is refused before any stream stops, naming both rows.

A `set mode=` of the row the link runs brings nothing up and exits 0. It prints one line, `cam0/B: the link runs this mode, so mode is mode6_1920x1080_raw10 already`. It answers so beside a pipeline that holds a link, too. With no `nxsd`, a `set mode=` of another row brings the port up, so it refuses beside a held claim as `nxs up` does. It hands the port nothing.

`set` reaches every head by its rows, at the camera door ([Interface Description §4](../nxs-host-interface/)) or on a bare head's camera engine in the host. `nxs describe <camera>` lists the parameters `set` takes: each row an APPLY commit takes, by its name, a read-only row left out. It adds `fps`, `gain_db` and `mode` where the rate, the gain and the mode rows stand. Such a parameter takes a whole number in its row's unit, so `set gain=12000` is 12 dB in millidecibels on every head. `exposure` also takes a time (`4ms`, `4000us`), and `gain_db` takes decibels. `fps` takes a rate in frames per second, which the laws judge before it is committed in milli-frames per second.

`set` takes no STREAM, TRIGGER or read-only row. A `set` of `mode` moves the mode, the NXS Hub's `sync_source` the trigger, and `up` and `down` the stream.

A value past a range row's bounds commits at the bound, and `set` prints the value in effect beside the one asked. `nxs camera-cam0-a set gain=60000` prints `link A: gain 48000 mdB on its camera door at 0x33 (60000 mdB asked, clamped to the row's maximum)`. An enum row refuses a value off its list and names the values it takes. A camera-map parameter selects no link window, so `set` on one link of a running pair keeps the other link's video.

A session that a camera node or a pipeline holds on the link changes nothing of this. `set` commits the row through the port's holder on the camera door or the head. Its line names the value in effect in the row's unit, as above.

On a SiMa Modalix a camera node or a pipeline's `nxssrc` follows a head with no NXS Pod while its line reads `camera controls: followed` (§4.11). A `set` there prints the same line as with no session, `link B: gain 6000 mdB on its head at 0x1b`.

A head with no NXS Pod runs on the host's camera engine, which opens its personality's image by the camera map. `nxs compose` refuses an image without one before it installs a file, naming what the personality lacks: `camera-cam0-a: gatecam declares no exposure and frame_length controls, and a head with no NXS Pod needs them`. `nxs personality check` states the same fact, and passes.

On a bare head `set` commits the same row, and the line names the head's address. `nxs cam0/B set gain=6000` prints `link B: gain 6000 mdB on its head at 0x1b`. `set gain=<N>` on a bare head is N millidecibels, never the analog gain register's value. So a register value written as `set gain=60` asks 0.06 dB, and the line names the value in effect beside the 60 mdB asked. Write the gain as `gain_db=<dB>` or `gain=<mdB>`.

Under frame sync the NXS Hub's generator pulses once per frame. The exposure is the trigger pulse's low time plus the sensor's trigger offset, so the rate sets it. `nxs describe nxs-hub-cam0` states that fact at `exposure` without a number, and `nxs describe cam0` prints `fsync 30 fps`. The capture stack's loop drives gain alone. A `set` of `exposure` on a synced link and the NXS Hub's declared `exposure` are refused with that fact. A shorter exposure needs a higher rate or less light.

Under the `set` refusal stand `nxs <nxs-hub> set sync_source=free` and `nxs <nxs-hub> set sync_fps=<rate>`, at the fastest rate the laws take. Each stands only where it composes on the host's rows, on the port as it runs. Where the NXS Hub declares a `gain` and no `exposure`, free run reads as the declaration with an `exposure`, then `nxs compose`. Under `sync_source: external` the line names the trigger driver's `width_us`, which sets the exposure, and offers no rate. A driver that states no `width_us` is named in its place, `cam0: under external the pulse of nodes.trigger paces the exposure, and nodes.trigger states no width`. Its one way is free run, else `nxs describe <port>` where free run does not compose.

A `set` of `sync_source` or `sync_fps` runs under `nxsd` alone. It composes the port again with the value, and the laws judge it there, so a value they refuse changes nothing. `nxsd` then brings the port up on that image and counts each camera link's frames at its rate. A count that holds prints `cam0: verified 60.0 fps (A 60.0, B 59.9)`, and the port runs that image until the next `compose` or a restart of `nxsd`. A rate to keep goes into the declaration. With `nxsd` stopped the `set` is refused in one line that names the parameter and `nxs compose`.

A `set` of a free-running link's `fps` commits the rate row and prints its commit line. A camera node runs while its link is up, so the set ends no camera node whose link stays up.

Under free run the NXS Hub's `exposure` without its `gain` is refused naming the capture stack's exposure loop, which sets the exposure. On a SiMa Modalix each camera node's frame session sets the camera's V4L2 controls. A colour link's values come from SiMa's own 3A on the link's ISP context, and a monochrome link's from the library's exposure law. Each starts from the exposure and gain the camera holds.

A Jetson's capture service runs auto exposure on every link but a synced pair's follower, a link a declared `gain` locks and a passive link. A `set` of `exposure`, `gain` or `gain_db` on such a link is refused before any write. The line reads `cam0/A: the image processor's auto exposure sets exposure on this link, in …`, with `gain` for a gain and the session the loop runs in. Its next line, `  - nxs <camera> set auto_exposure=off`, takes the loop off the link. The refusal stands only while a process holds the claim of the link's session, the process the line names. With no claim held, as on a port that is down, no loop runs, and the `set` is not refused for it.

Under frame sync the next frame undoes two sets whatever the record locks, so each is refused first with its own line. A `set` of `exposure` on a link the pulse paces names the pulse's low time. A `set` of `gain` on a followed pair's link B names link A's capture session, which decides the pair's gain. The pulse's line stands whether or not a process holds the link's session, since the pulse paces the head either way. The pair's stands while the claim is held, as the loop's refusal does.

On a SiMa Modalix the session's writer runs on the same links, in the capture session of whichever process opens the link. A `set` there is refused the same way, and its line names the claim's holder. It reads `in the capture session of nxsd's camera node (pid 2210)`, `nxs-camera's` for a node `nxs-camera` started, or `in nxssrc (pid 4411)` for a pipeline that opens the link itself. On a link a declared `gain` locks, the writer writes nothing and a `set` of `exposure` writes the value. A camera node the operator may not open fails in one line that names the node and the group that owns it. A generic Linux host runs no loop, and the `set` writes the value.

A declaration under a refused `set` is one of two kinds. Most keep the `set`: each stands only where it composes on its own, and the same `set` then passes every refusal above on it. The others name the declared row that owns what the `set` asks and take its place. Those are the NXS Hub's `gain` under a camera's `gain` or `gain_db`, a connector camera's own `gain`, and the trigger driver's `width_us` under `external`. The `set` stays refused once that row is declared, since the row decides the value.

A declaration that writes the row the `set` asks at another value is not offered, but under a line placed at that row. That line refuses the value itself and names the values its law takes, as `fps 77`.

Frame sync runs a pair. A port declared `fsync` with one camera link is refused by `describe`, `up`, `compose` and a `set` of `sync_source`, with `frame sync runs a pair, and the port has one camera (link A)`. A finding of `describe` and `compose` and the `set` each print it as `nodes.nxs-hub-cam0.parameters.sync_source: frame sync runs a pair, and the port has one camera (link A)`. Under a finding the line reads `nodes.nxs-hub-cam0.parameters.sync_source: free`, and under the `set` it reads `nxs describe cam0`, since free run is what the `set` leaves. Where the NXS Hub declares a `gain` and no `exposure`, it adds `, with nodes.nxs-hub-cam0.parameters.exposure`, since free run refuses that gain alone. A schedule step that finds a pipe without video takes the link down, and the bring-up's line names the step, `cam0/B: its <schedule> schedule failed at step <n> (video lock on link B (pipe Z)): <cause>`.

A frame-synced pair of one camera kind runs one gain. Link A's capture session decides it, and `nxsd` copies it to link B's head every frame (§5.10). `nxs describe cam0` names who decides it (§5.11). The NXS Hub's `gain` locks the camera links at one analog gain, which `up` writes to each head under the sensor's register hold. `up` writes it after the trigger and before the delivery count, and writes a declared `exposure` after the gain. A join, a retime and a change of sync write both again, and the capture sessions run their loops locked at them.

Under frame sync it locks a pair of one sensor kind. In free run it locks every camera link together with the NXS Hub's `exposure`, the exposure those sessions then run. A gain past the sensor's ceiling or between two of its steps is refused naming the gains that fit. The refusal reads `nodes.nxs-hub-cam0.parameters.gain: 48.1 is past framos,imx900's 48 dB`, and the IMX900 takes 0 to 48 dB in 0.1 dB steps. So is a gain on a port the lock does not fit. A `set` of `gain` or `gain_db` on a port whose links run one gain is refused naming the declared gain.

A camera on a connector without an NXS Hub carries `gain` and `exposure` as its own parameters, and the same laws judge them. Where it declares both, a `set` of its `gain` is refused with `cam1: the camera's declared gain locks the link at 12.0 dB`.

An IMU or magnetometer click's `orientation` parameter, a rotation code name (§4.9), declares the mounting. `compose` converges the device to it with the click's other parameters, and `nxs generate --freeze` adopts the device's current code. A mismatch reports as `config` drift (§5.8). Solved calibration coefficients never enter the declaration. They are per NXS Pod device state, persisted on the device.

A click node's `type`, a personality name, resolves against the personality store first, then the shipped set. The store is `/opt/aliensense/personalities/<name>/`, and `/opt/aliensense/patches/` is read after it. The shipped set is the wheel's `nxs/click_personalities/<name>/`, in the store's shape: `<name>.py` with its facts file beside it. An unknown name fails that NXS Pod and names the way to generate one, the Click Personality Reference's procedure from the datasheet to the personality.

NXS Pods sharing one host bus behind a multi-link deserializer all answer the fixed NXS Pod door `0x30` and the camera door `0x31` ([Interface Description §4](../nxs-host-interface/)). The bus layer must present each at distinct host-side addresses through the serializer's I²C address translation. Each NXS Pod link takes two translation pairs: link A maps `0x32` to `0x30` and `0x33` to `0x31`, and link B `0x34` and `0x35`. A link with no NXS Pod and no camera takes none, and `compose` clears the pairs an earlier rider left.

An NXS Pod's alias, its NXS Pod door's, is `0x32` on link A, `0x34` on link B, and `generate` probes both on every leaf bus. A camera head on a link without an NXS Pod is presented the same way. It answers at its link's head alias, `0x1E` on link A and `0x1B` on link B, unless its camera node pins `host_address`.

The declaration is held to it. Behind an NXS Hub with several NXS Pods, each alias and the address above it reach one NXS Pod alone, never a strapped address. An NXS Pod's `address` pin names the address it straps, and the load refuses one that lands on another NXS Pod's alias: `<path>.nodes.nxs-pod-cam0-a.parameters.address: link A's alias 0x32 puts the NXS Pod's alias at 0x32, nxs-pod-cam0-b's strapped NXS Pod door, and two NXS Pods at one address merge`. The lines under it ask each NXS Pod's `address` for the address it straps. Mux parent adapters are excluded, since a trunk only duplicates a child's NXS Pod, and any address the declaration names is swept too. The platform owns the translation, whether in devicetree, the capture stack or a boot service, and it is programmed before first contact.

An NXS Pod's `alias` and `door` answer apart, and neither is the NXS Hub's address or a link's source's. The load holds an NXS Pod alone on its NXS Hub to the same law.

Two un-aliased NXS Pods answering one address return merged reads. Probe succeeds while the serial belongs to neither board, and writes reach both NXS Pods at once. `generate` declares no NXS Pod for such an answer and names it in a `scan:` line, `scan: i2c <bus>@0x30: serial <s> is the AND of <a> and <b>: several NXS Pods answer there at once`. A firmware string outside printable ASCII gives the reason `its firmware string is not printable ASCII` instead.

Prefer stable names over enumeration order on multi-connector hosts. A serial link takes its stock `/dev/serial/by-id/...` name as a host port, `host.usb-FTDI_FT232R_USB_UART_A50285BI-if00-port0`. An I²C NXS Pod on a camera connector's bus takes the connector's I²C member, `host.cam1.i2c`, which the host resolves to its udev alias. Connection matching resolves aliases, and `generate` reports buses and serial ports by their stable alias when one exists.

An NXS Pod's own parameters declare its output rates: `decimation`, the device-wide gate, and `decim.accel`, `decim.gyro`, `decim.mag`, `decim.temp`, `decim.press` and `decim.scalar` per SI subject. A declared parameter is enforced, and an absent one stays as the NXS Pod has it. `compose` commits a differing parameter through the NXS Pod's door, as `set decim.temp 40→25`, and persists it. An NXS Pod's door is reached over I²C, so over Cyphal alone `compose` leaves the parameters with a note naming the connection. Drift reports them as `rows`.

One board is one NXS Pod, however many connections reach it. A board on I²C behind a deserializer *and* on CAN-FD is one NXS Pod node with a connection into each port. Its connections are tried in a fixed order: the camera chain, then the `ser.i2c`, `can` and `serial` ports, whatever the file's layout. Every command uses the first connection that answers, so a dropped connection degrades instead of failing the NXS Pod. `compose` reports it as `edge …: down` and `describe` as `degraded`. Before writing anything, `compose` checks that every other answering connection serves the management connection's serial.

It fails the NXS Pod on a mismatch, which is a wrong connection or two un-aliased boards merged on one address. `generate` groups same-serial hits into one NXS Pod automatically, a connection into the port each answered on. The local connection manages, and the network and debug connections are fallbacks. The parser rejects one connection or one pinned serial declared by two NXS Pods. `compose` fails an NXS Pod whose observed serial another NXS Pod already claimed.

### 5.2 Converge

```sh
nxs compose --dry-run
nxs compose
```

```
✓ imu-mast (i2c /dev/i2c-9@0x30)
    deploy panel: Iam20680
    active: Iam20680
✓ fl-knee (can can0 node 10)
    commission node-id 10 (now 125; adopts on next power-cycle)
    deploy panel: Iam20680
    active: Iam20680
```

Per NXS Pod, `compose` works in a fixed order. It opens the management connection, the first connection that answers, checks the serial and checks the identity across connections. Then it flashes firmware where pinned (§5.4) and commissions the node-ID on every CAN link. An NXS Pod behind a camera port takes its firmware in its port's bring-up instead (§5.11). It converges the personality panel, then commits the NXS Pod's own declared parameters through its NXS Pod door and keeps them (§5.1). The Cyphal devices follow the NXS Pods, each converged by its registers (§5.13).

An NXS Pod behind a camera port converges its panel once its link is up, while the step holds the port's bus. No port comes up again for it, so the camera keeps its stream. After a start of the machine `nxsd` may still bring up a port the compose does not change. Compose then says `cam0: nxsd is bringing the port up, waiting for its verdict` and waits up to 120 s. A bring-up that goes on longer has the line `cam0: nxsd is still bringing the port up after 120 s`, and the NXS Pods behind it are left with exit 0. Ctrl-C ends the command alone: `nxsd` waits on and lands the personality, and the next `nxs` command that changes a port waits behind it.

A link that is not up leaves its NXS Pod with `<nxs-pod>: its link <link> is not up, so compose lands no personality on it`, with the command that brings the link up under it. On a port that waits for a reboot that is `reboot, then nxs compose`. An NXS Pod with no Click then prints no line, since its camera's personality lands in the bring-up after the reboot. A port's bus another program holds past the wait fails that NXS Pod alone, and compose goes on to the rest.

`nxs compose --dry-run` names the generation and each port's graph image. Of the NXS Pods it names what a compose would erase or replace, and no other step (§5.11).

Before it reads the declaration, `compose` reads each node's type. A type no installed package describes, which a node of the release offers, makes `compose` ask once for every such node, `install imx900, as5047d from the release? [y/N]`. A yes runs `nxs install imx900 as5047d`, and the run goes on. `--yes` answers the question and the license. Without a terminal, in a dry run and on a no, `compose` refuses with the `nxs install imx900 as5047d` line. A type no node of the release offers stops it with the generation path: the `nxs-generate-personality` skill writes the personality, and `nxs install <directory>` lands it.

Compose is idempotent and repairs proportionately. An NXS Pod that already matches reports `converged` and is not written to. A parameter tuned away from the declaration (`retune sample_rate 250→100`) is fixed in place with no store wipe and no sample gap.

Only a wrong personality or a changed sensor list redeploys the panel. An NXS Pod's store holds its cam personality in the `CAMERA` socket beside the panel's `CLICK` socket. Compose replaces the `CLICK` socket's image alone, so the cam personality stays. NXS Pods fail independently, and the exit code is non-zero when any NXS Pod failed.

`--pod NAME` restricts a run to one NXS Pod. One behind a link converges where its port's record reads the link up, and is refused otherwise. The firmware image another NXS Pod pins and the store lacks does not stop it. An NXS Pod of a port whose owner runs on another machine is refused, and the line names the port:

```text
<nxs-pod>: it stands in the root <port>, whose owner <module> runs on another machine, and --pod converges an NXS Pod a root here reaches
  - nxs compose
```

### 5.3 Identity: role names, serial as the guard

An NXS Pod is one board, named by its role, and the connections into its ports are the ways the host reaches it. A replaced board inherits the role's configuration with no edit to the declaration. The declaration is the one source of the NXS Pod's identity. A `serial` parameter pins it and fails compose on a mismatch, so a pinned swap is an edit to the declaration. Compose reads the serial over the management connection. Every other declared connection that answers must serve the same serial.

`nxs generate` pins the serial each NXS Pod it declares reports. A board swapped after that fails `compose` until you edit the pin or drop it. Without a pin the board is fungible. The state file records the serial it reports, and compose never refuses a changed one. A swapped board on an unpinned NXS Pod adds the action line `serial <new> (was <old>)`, and the compose goes on. `nxs describe` prints `! serial: MISMATCH` only where a declared pin differs from the serial the NXS Pod reports.

On a shared CAN trunk, factory-fresh NXS Pods all boot at node-ID 125, so bring them up one at a time. Power one on and run `nxs compose`: the NXS Pod is found at 125, commissioned to its declared `can_node_id`, and its serial recorded. Then power the next and re-run. Each run converges one more NXS Pod, and the finished ones report `converged`.

### 5.4 Firmware pinning

An NXS Pod's `firmware` parameter, `"X.Y[.Z]"`, pins it to a version held in `/opt/aliensense/firmware/`. The pin matches the version in each image's MCUboot header, and filenames are irrelevant. Compose flashes on any provable mismatch, up **or down**. A release image carries its build identity. An NXS Pod runs it exactly when it reports that identity, a release candidate's (`vX.Y.Z-rc1-0-g<sha>`) included, as `run firmware` judges a push.

A build identity names its commit at a release tag too, `vX.Y.Z-0-g<sha>`. An identity ending in `-dirty` names a working tree and never converges: compose flashes such an NXS Pod on every run. A push the NXS Pod does not boot into fails the NXS Pod with the line every path prints, `the push did not take: the NXS Pod answers <build>`. The next step is `reflash the release's bootloader and application over a debug probe`. A port's bring-up refuses the NXS Pod's link, and it pushes no more while the NXS Pod still answers that build. A new generation or a restart of `nxsd` pushes once more.

An NXS Pod serves the key its bootloader took. A port's bring-up refuses a build signed with another key before the push, and names both keys by kind: `its bootloader takes the development key, and the image is signed with the release key`. A development bootloader's next step is `reflash the release's bootloader and application over a debug probe`. A release bootloader's next step is `nxs install`. An NXS Pod that serves no key takes the push.

For an image without an identity, a release build identity proves its full version and decides alone. A device serving a prerelease or untagged identity proves no version and converges through the tool's own flash records. An NXS Pod on a camera link takes its firmware in its port's bring-up alone, which flashes it by the identity its image carries (§5.11). Compose therefore refuses an NXS Pod there pinned to an image without one before anything acts, naming the image and `nxs install`.

An NXS Pod without a pin takes the tool's own release. Where the images of two release candidates carry the same header version, it takes the one whose identity is the tool's own build. That is the long `git describe` of the tool's commit, `vX.Y.Z-0-g<sha>` for a release wheel. When every image of that version carries another identity, the NXS Pod fails with `no image of <identity> for firmware <version>`, the images it found and `nxs install`. Nothing is flashed then. A firmware rollback is an edit of the pin and an `nxs compose`, or `nxs compose --rollback` to a generation that pinned the earlier build (§5.11).

The release's image is `firmware/nxs-vX.Y.Z-firmware.bin` inside its assets tarball, which `nxs install` places in the store.

```sh
nxs compose
```

An NXS Pod whose running version differs from the pin is flashed, up or down.

The device reports its full build identity on every transport: the `aliensense.nxs.fw.describe` register over Cyphal, the build-info transfer over I²C (Interface Description §6.10). Firmware that lacks the build-info transfer serves a bare MAJOR.MINOR. A MAJOR.MINOR mismatch always flashes, and the state file refines convergence to the exact pin.

A recorded patch different from the pin flashes. A proven MAJOR.MINOR match with no record is left alone, so a correctly-pinned NXS Pod is not reflashed on its first `nxs compose`. On firmware old enough to predate the `FW_VERSION` registers, I²C serves no version. So the first `nxs compose` with a pin flashes once, and later applies trust the record.

### 5.5 Live changes, then freeze

The `describe`, `run` and `set` actions work on suite-managed NXS Pods. Imperative tuning is the authoring mode. A declared NXS Pod's name addresses it, and the declaration supplies the transport and link, replacing `-t/-b/-p/-a`:

```sh
nxs describe imu-mast
nxs imu-mast set accel_fs=16
nxs imu-mast run view --hz 50
```

A set on a declared NXS Pod prints a breadcrumb once it lands, never a block. A set the NXS Pod refuses prints its refusal alone:

```sh
nxs -b /dev/i2c-9 -a 0x30 set accel_fs=16
```

```
note: NXS Pod 'imu-mast' is suite-managed — this change reverts on `nxs compose`; keep it with `nxs generate --freeze`
```

Both resolutions are one command. `compose` makes the declaration win, and the device is retuned back. `nxs generate --freeze` makes the device win. It adopts the active personality's full live parameter set into the parameters of the NXS Pod's click node in suite.yaml, editing only those values. Comments and layout survive:

```sh
nxs generate --freeze --dry-run
nxs generate --freeze
```

```
froze the camera ports into /etc/aliensense/suite.yaml
✓ imu-mast: froze
    accel_fs: 8→16
```

```sh
nxs compose
```

`nxs compose` recompiles the stored image so the tuning survives power-cycles.

`nxs generate --freeze` freezes the Click of every declared NXS Pod, with no narrowing to one. `--dry-run` prints each node it would change with its rows, `<node>: <row> <value>, …`, then `dry run: would write <path>`. Each NXS Pod's `✓ <nxs-pod>: would freeze` lines follow, and the run writes nothing. Of the NXS Pods it updates the declared ones and their declared personalities only. A tuning session on an undeclared personality needs its click node in the declaration first. A firmware pin is an edit to the declaration (§5.4).

It writes into the file `-c` names, else `suite.yaml`. It keeps no value of a camera port: no camera's `mode`, no rate and no sync. On a host with camera ports it prints `froze the camera ports into <path>` all the same. That line does not mean that a port's values were written, and the next `nxs compose` brings the declared ones back:

```
$ nxs nxs-hub-cam1 set sync_fps=25
cam1: verified 25.0 fps (A 25.0, B 25.0)
$ nxs generate --freeze
froze the camera ports into /etc/aliensense/suite.yaml
$ nxs compose
cam1: verified 30.0 fps (A 30.0, B 30.0)
```

To keep such a value, write it into the node's `parameters` in `suite.yaml` by hand, here `sync_fps: 25` on `nxs-hub-cam1`. Then run `nxs compose`. A rate takes effect at once. A camera's `mode` can ask for a reboot, also where the `set` of it asked for none.

One line per NXS Pod follows: `✓ <nxs-pod>: froze`, `would freeze` or `unchanged`, or `✗ <nxs-pod>: failed` with the reason under it. An NXS Pod behind a camera port has a line where it has a Click. A Click there that does not freeze ends the command in 1. So does an NXS Pod behind a camera port that runs no Click personality, `failed: no active personality to freeze`.

A host whose package states no camera connector prints `froze <path>` in place of the camera ports' line.

### 5.6 Decommissioning

An NXS Pod leaves the suite in two explicit steps: blank it while still declared, then delete its node and connections from the declaration. Deleting the node alone deprovisions nothing. The tool never touches devices the declaration does not claim.

An NXS Pod with no click node declares an empty store. So delete the NXS Pod's click nodes and their connections, then run `nxs compose`:

```sh
nxs compose
```

`nxs compose` stops the personality and empties the `CLICK` socket, `erase Iam20680 0x<crc> from imu-mast's CLICK socket (declared empty, the NXS Pod runs Iam20680)`. The line names the image, the CRC-32 its socket serves, the NXS Pod and the socket. A click personality appearing later reads as `personality` drift.

The head socket follows the same law. An NXS Pod whose `head` no camera joins declares an empty `CAMERA` socket, so take its camera node and that connection out to clear it. `nxs compose` then deletes the cam personality the socket holds, `erase Imx900 0x<crc> from nxs-pod-cam0-b's CAMERA socket (declared empty)`. The head streams on until the port's next bring-up.

The clear runs once the port's shape composed. Behind the pixelmate NXS Hub an NXS Pod with no camera composes alone on its one link. Beside a camera link, or beside the other link's NXS Pod with no camera, the NXS Hub refuses the shape first.

Either socket is erased whether or not this host's store holds its image, and `compose` cannot put back an image the store lacks. To keep one, install its personality and declare its part before the compose. `nxs compose --dry-run` says it before, `would erase ...`, and erases nothing. `nxs describe` names it as well. Both name the connection that keeps the image.

Install your own personality first, since the node alone brings the installed one of that name. A second compose finds the socket empty and prints nothing for it.

A declared Click replaces any other image in the `CLICK` socket. Where no compose of this host landed that image, compose says `replace Custom1 0x<crc> with Iam20680 in imu-mast's CLICK socket`. The dry run and `describe` say it before, `would replace ...`. A socket whose image the NXS Pod cannot describe is cleared unnamed, `clear head (declared empty, the NXS Pod holds a cam personality)`.

A blank store keeps the board addressable: node-id, subject remaps, and decimation factors survive, so the NXS Pod is one `nxs compose` away from service. To hand the board on at the factory node-ID, commission it back to 125 in the same session:

```sh
nxs imu-mast run commission --node-id 125
```

On a shared CAN trunk that returns the NXS Pod to node 125, so revert one board at a time.

State entries for NXS Pods the declaration has dropped are never deleted automatically. Drop them by editing `state.yaml`.

### 5.7 Time discipline

Once `compose` converges, it seeds each NXS Pod with the host's clock offset, so the suite shares one timescale. A seed that fails is a note on the NXS Pod, `time sync not seeded (<reason>): the next nxs compose tries again`. Synced NXS Pods render their status LEDs in phase, and the Cyphal SI subjects carry comparable timestamps.

After that the ROS 2 bridge that serves an NXS Pod pushes the time to it, under `nxsd` or by hand (§5.10). An NXS Pod with no bridge has the seed alone, and its time expires ten seconds later. Under `nxsd` that is each NXS Pod on CAN, on USB or on an I²C bus of the host with no camera port. It is also one on a camera link whose samples no connection draws.

Once the time has expired, the NXS Pod's `sync` reads `-` in `nxs describe --json`. Its LED blinks out of phase with the others. The Cyphal SI subjects carry its own clock in place of the host's time. The stamps `nxs ros2` publishes do not depend on the push, since the host works them out itself.

The `nxsd` journal reads `<nxs-pod>/time: cannot start nxs-time-push: No such file or directory` for an NXS Pod with no camera port. The line names the push it does not get, and no install brings it.

Pushes repeat every second. Each push carries the estimator's offset, error bound, fitted clock rate and a validity window sized at ten push cycles. So NXS Pods hold synchronization to well under a millisecond between pushes.

Every push is verified against the NXS Pod's reported discipline record. A push the NXS Pod does not apply reports as a failed round. The discipline expires when ten consecutive pushes are lost. A stale NXS Pod reports unsynced rather than serving a bound nobody maintains, and the expiry scales with the configured cadence.

The bound is the most the offset can be wrong by as the push leaves. It rests on the recent clock reads, each of which holds the offset within half its round trip. A host clock that NTP slews by up to 500 ppm stays within it. `chrony` may slew faster, and the error can then pass the bound for some seconds at a time on serial and USB. A slow link or a busy bus makes it larger, and the true error is mostly far below it.

For unattended operation the daemon's bridges keep the discipline of the NXS Pods they serve. While one serves, `journalctl -u nxsd` carries `time sync <nxs-pod>: ±<bound> ms` once per NXS Pod. Each `compose` notes its seed on the NXS Pod, `time sync seeded (±<bound> µs)`. `nxs describe` reads the bound.

`nxs describe --json` reports each NXS Pod's discipline under its `sync` key. The full mechanism, surfaces, record layout and semantics, is in [Interface Description §6.8](../nxs-host-interface/).

### 5.8 Drift and health

```sh
nxs describe
```

```
declaration: OUT OF TUNE (1 finding(s))
  ! nodes.imu-mast: imu-mast deviates from its declaration: drift
  - nxs compose
imu-mast: i2c /dev/i2c-9@0x30  ok  serial 2f004b0032510f0011223344  fw vX.Y.Z-0-g<sha>  click personality Iam20680
imu-mast: outputs: accel_x accel_y accel_z temp gyro_x gyro_y gyro_z
imu-mast: ! drift: config
fl-knee: can can0 node 10  ok  serial 20313447504650150034005c  fw vX.Y.Z-0-g<sha>  click personality Iam20680
fl-knee: outputs: accel_x accel_y accel_z temp gyro_x gyro_y gyro_z
```

Each declared NXS Pod prints after the ports, each of its lines after its name. One on its own bus and one behind an NXS Hub's link print alike. The first holds the connection that answered, `ok`, its serial, its firmware and the click personality it measures with. The outputs it serves follow. An NXS Pod is one node and prints once. `nxs describe <nxs-pod> --json` holds the same lines under `lines`, and the bare form's document holds them under `nodes.<name>`.

A declared NXS Pod on its own bus that does not answer prints `<name>: <its connections>  NO ANSWER` and is a finding of the rig. It reads `! nodes.<name>: <name> does not answer on <its connections>`, with `nxs describe <name>` to read it again, and the declaration reads `OUT OF TUNE`.

While `nxsd` runs, `nxs describe` leaves the serial port of such an NXS Pod to a time push that does not start (§5.7). It does not read that NXS Pod: `imu-mast: not read, nxsd's time row holds serial /dev/ttyACM0 node 7`. Stop `nxsd` to read it. An NXS Pod on CAN is read beside `nxsd` under a node-ID of its own, 126.

An NXS Pod whose `ser` connector rides a camera link prints its own lines after the ports, like any declared NXS Pod. Its port's lines name each link and its camera door. A port of two IMX900 NXS Pods, each with a Click, reads as follows, and the NXS Pods' lines come after it:

```
declaration: IN TUNE
cam0/A: framos,imx900 1920x1080 RAW10, up, errors 2
cam0/B: framos,imx900 1920x1080 RAW10, up, errors 2
cam0: NXS Hub maxim,max96792a
  alive yes
  fsync 30 fps
  csi.overflow 0
cam0: link A
  locked yes
  video yes
…
cam0: link A camera door @0x33
  state READY
  mode mode6_1920x1080_raw10
…
cam0 settled: 153 values of generation 206 (--json lists them)
```

An NXS Pod on its own bus prints a further `! ` line for each way it deviates, and nothing where it agrees. The lines are:

* `! drift: config` for parameters, resolved with `compose` or `nxs generate --freeze`
* `personality` for the click personality, `shape` for the stored panel, `rows` for the NXS Pod's own parameters (§5.1), and `fw`
* `! drift: ?` where a read the comparison needs failed
* `! cal: STALE` for the calibration guard (§4.9)
* `! vm: no-probe` for a personality whose probe failed
* `! vm: probing` for a personality that still probes, or whose probe passed and that has sent no sample yet
* `! vm: no-click` for a socket no Click answers in
* `! serial: MISMATCH` for a declared `serial` pin the NXS Pod does not report
* `! link: degraded …`
* `! interface: release <x.y>, an earlier interface; nxs compose upgrades it` for an NXS Pod of release 1.0, 1.1 or 1.2

`config` compares the click personality's parameters and nothing else. The `stream` parameter starts and parks the sampling, and the device's own parameters belong to no personality. No drift reads either, and no freeze adopts them.

An NXS Pod of an earlier interface prints its connection, the state `EARLIER INTERFACE` in place of `ok` and the `! interface:` line. The command exits 1 until `nxs compose` upgrades the NXS Pod (§3.7).

Each NXS Pod that deviates is one finding of the rig, which names the kinds of its `! ` lines. An NXS Pod that answers and does not run its declared personality prints its `! vm:` line. Its VM is idle, in error or past a failed probe. The finding reads `! nodes.<name>: <name> deviates from its declaration: vm`, with `nxs compose` under it, and the declaration reads `OUT OF TUNE`. `nxs compose` fails such an NXS Pod on the redeploy's verdict, `the Click in the NXS Pod's socket answers at 0x69 and fails the probe of the deployed personality` for a Click that is not the declared sensor.

For a socket no Click answers in, `nxs compose` brings the NXS Pod up without the Click and ends 0. Over the declared panel it writes nothing to the store, since the NXS Pod probes the socket again every second. A bare `describe` then prints `! vm: no-click` under the NXS Pod, and its finding is the same `vm` deviation with `nxs compose` under it. A Click on SPI that fails its probe fails the NXS Pod, since an empty socket and another part read alike there.

A Click the declaration draws on an NXS Pod that runs no click personality is a finding by the Click's node. It reads `! nodes.<click>: <nxs-pod> runs no click personality, and the declaration draws <personality> on its mikroBUS socket`, with `nxs compose` to land it. The declaration then reads `OUT OF TUNE`.

`nxs compose` reads a deployed personality whose probe passed and that has sent no sample again for up to 6 s. A Click at 1 Hz sends its first sample inside that bound, and the NXS Pod converges. A compose that meets such a Click before its first sample redeploys nothing. One still without a sample then fails the NXS Pod on `its probe passed and the deployed personality has not measured yet`. Under a declared empty panel, `nxs compose` clears an image its store does not keep and no host named, `clear panel (declared empty, the NXS Pod runs an image loaded into RAM)`. An NXS Pod that does not answer at all is a `NO ANSWER` row.

An NXS Pod that runs a personality its declaration does not name prints `! drift: personality`, and `shape` joins it where the stored panel differs. Its finding reads `! nodes.<name>: <name> deviates from its declaration: drift`, with `nxs compose` to clear the `CLICK` socket. An NXS Pod with no click node declares an empty panel, so any personality it runs is such drift. `nxs compose` parks its runner, so its idle VM prints no `! vm:` line. With no personality running, the calibration guard has nothing to compare, so it prints no `! cal:` line either. `--json` keeps its `cal` verdict.

Over I²C a Click's name of 8 letters may be the start of a longer one. A Click whose stored image has the CRC-32 of the declared one is the declared Click. For any other, the type in the running image's records tells them apart. Where that type does not read, `nxs compose` deploys nothing and fails the NXS Pod in one line, and a freeze ends in the same line. It reads `the type of its Click Iam20680 does not read: <reason>`, and names `run reboot` where a second run ends the same way.

A port whose last bring-up `nxsd` refused, with a link still unknown, closes its lines with that refusal. It reads `cam0: the last bring-up by nxsd stopped 43 s ago: <reason>` with `  - nxs compose` under it. A port whose bring-up waits for a reboot reads `cam0: reboot needed` after its lines.

The rig runs the generation the last `nxs compose` recorded (§5.11). A declaration edited since, or one a rollback left apart from the generation it activated, is a finding of the whole declaration. It reads `! declaration differs from generation 7: nxs compose`, with `leave generation 7 running` under it. The declaration reads `OUT OF TUNE` until `nxs compose` records the file as it stands.

A running generation whose declaration does not load on this host is a finding too, as once a personality it names leaves the store. A Click's `.nxs` installed in place of its source does the same where the generation declares a run value the image was not built with. It reads `! <state>/generations/7/declaration.yaml.<path>: <fact>`, with `nxs compose` under it. A declaration file that is gone or holds no YAML reads `! <state>/generations/7/declaration.yaml: <fact>` in one line, with `nxs compose` under it.

`nxs describe <node>` of one of its nodes prints that line alone. Where the file does not read, `nxs describe <name>` prints it for a node's name and a type's alike. None of its roots is read until `nxs compose` records the declaration in force. `nxsd` logs the same fact at boot and holds no root.

An NXS Pod on a camera port's bus is read under the port's bus lock. Every program on the host takes that lock for each transaction it makes on the bus. A user outside the state store's group is refused with `sudo usermod -aG i2c "$USER", then log in again`. Where another run holds the ports and `describe` holds none, it says `<holder> holds the roots` once. It then reads each port as the state store keeps it.

A lock file of the state store that is a link, no plain file or a file with a second name is refused. The command ends in that refusal, `<file>: the lock file is a link`, with `rm <file>` under it. `nxs describe <port>` prints that refusal alone, with no port line before it, and exits 1, as `nxs up` and `nxs down` do. Under `nxsd` the library refuses each take of that bus's lock. Its journal reads `[W][nxs] cam-i2c-9.lock: refused, no regular file` for a link at bus 9's lock file.

The command is read-only on the bus. It exits 1 while any finding stands, so a deployment script gates on it.

`nxs describe --json` serves the same tree as data, with the verdict as the top-level `ok` and the list as the top-level `findings`. Its `declaration` holds the file's `path`, its `sha256` and `differs`, whether it differs from the current generation's. Each finding is an object: `where`, the node path it names, `fact`, `alternatives`, and `text`, the line the command prints. A finding the declaration's file states names its node, `nodes.nxs-hub-cam0.parameters.sync_fps`. An NXS Pod's live finding names its node, `nodes.imu-a`, and a port's names the port, `cam0`.

A port's entry under `roots` names the node that owns the port under `owner`, and `here` reads `false` where that node runs on another machine. Under `resources` it carries each link's `state`, its why as `refusal` where one stands, and `errors` with `errors_since` past 0. `nxs describe <port> --json` prints the same entry.

The document also carries the declaration as its `graph`, the read-only view an editor of the declaration renders. Each node comes in the declaration's order with its `type` and `parameters`. Its `state` is what the rig answers for it: `present`, `absent`, or `unknown` where nothing read it, as on a held bus. Each node also carries a `findings` list. Each connection is an object with its two ports, `from` and `to`. The `rig` and `graph` definitions of the shipped `surface` schema state the documents.

### 5.9 Serving compiled personalities over Cyphal

`nxs compose` uploads per NXS Pod. For mass distribution over the Cyphal file protocol instead, compile once and serve to many nodes:

```sh
nxs personality check ./my_imu -o ./personalities/my_imu.nxs
yakut file-server ./personalities &
```

`-o` checks the personality at the path, then compiles it to the artifact with no device attached. The path is a directory, a `.py` or `.yaml` of a pair, or a `.tar.gz`, and `--param KEY=VALUE` sets the parameters it compiles with. A compiled `.nxs` is refused, since it is the artifact already. The file server serves the directory. Per node, command a `LOAD_FROM_FILE` with the artifact name ([Interface Description §6.1](../nxs-host-interface/)).

Provisioning artifacts are build products with a paired-format lifetime. Regenerate the directory with the matching `nxs` tool after a firmware MINOR update. The tool refuses a stale artifact with its rebuild command.

### 5.10 Serving the suite to ROS 2

`nxs ros2` publishes decoded samples onto standard ROS 2 topics, mapped automatically from the device-served field descriptors by semantic, with no per-sensor configuration. With a declaration it bridges the whole suite. **Each NXS Pod becomes its own ROS 2 node** in namespace `/<base>/<nxs-pod>`, so `ros2 node list` shows one node per NXS Pod. Without a declaration it bridges the connected device, exactly like every other command.

`--pod NAME` narrows to one declared NXS Pod. Explicit transport flags (`-t`/`-p`/`-b`) always select one ad-hoc device on flat `/<base>/…` topics, even when a declaration exists. `$NXS_*` environment defaults do not, and only typed flags override the declaration.

One bridge serves an NXS Pod per host. `nxsd` serves each NXS Pod that a camera port reaches and whose `samples` the declaration draws into `ros2.records` (§5.1). A `nxs ros2` beside it refuses to start in one line that names the daemon and the next command:

```
nxs ros2: nxsd (pid 812) runs this host's NXS Pod bridge, so a bridge of your own needs sudo systemctl stop nxsd first
```

On a host without the daemon, a second `nxs ros2` or a second launch serving an NXS Pod refuses to start and names the holding process. Concurrent bridges would duplicate every ROS node and contend on the device buses. `nxs ros2 --plan` takes no such lock and runs alongside a live bridge.

`nxsd` runs no bridge for an NXS Pod on CAN, on USB or on an I²C bus of the host with no camera port. `nxs compose` takes a declaration that draws its samples into `ros2.records`, and no topic comes. Stop `nxsd` and serve it by hand, in a shell that sourced ROS 2:

```sh
sudo systemctl stop nxsd
nxs ros2 --pod nxs-pod-i2c-10-30
```

The stop ends every topic `nxsd` serves on this host, those of the camera links, the encoders and the other NXS Pods. End your bridge with Ctrl-C, then start them again with `sudo systemctl start nxsd`.

`nxsd` runs one sample bridge for each drawn NXS Pod that a camera port reaches, a process of its own: `nxs ros2 --pod <nxs-pod> --topic-base nxs`. `pgrep -af 'ros2 --pod'` shows each one. `journalctl -u nxsd` carries its lines and its start, `<port>/ros2-<nxs-pod>: started <python> (pid <pid>)`, where `<python>` is the interpreter of the tool's environment. A generation that draws no `samples` of the NXS Pod ends its bridge.

Where a running `nxsd` serves the NXS Pods, the launch starts no NXS Pod bridge and logs `nxsd (pid <pid>) serves the NXS Pods; the launch starts no bridge`. It runs the rest, RViz and the transforms under `viz:=true`.

Suite roles are dashed (`imu-mast`, `nxs-pod-i2c-10-30`). ROS names allow only `[A-Za-z_][A-Za-z0-9_]*`, so the bridge sanitizes each token. An NXS Pod on a camera link publishes beside its camera, so `nxs-pod-cam1-a` publishes under `/nxs/cam1/A/`. Any other NXS Pod publishes under its node's name without a leading `nxs-`. So `nxs-pod-i2c-10-30` publishes as node `nxs_pod_i2c_10_30` under `/nxs/pod_i2c_10_30/`. Its `frame_id` is the node's sanitized name, `nxs_pod_i2c_10_30`.

On a shared CAN bus the bridge opens one Cyphal node per NXS Pod, claiming host node-IDs downward from the tooling default. Commission device node-IDs below the top of the ID space (§4.3) so host tooling never collides with an NXS Pod.

Install nxs into a sourced ROS 2 environment (§3.5). One wheel serves both Humble and Jazzy. Preview the topic layout without ROS, then launch:

```sh
nxs ros2 --plan
```

```
imu_mast:
  nxs/imu_mast/imu          sensor_msgs/msg/Imu          accel_x accel_y accel_z gyro_x gyro_y gyro_z
  nxs/imu_mast/temperature  sensor_msgs/msg/Temperature  temp
```

```sh
ros2 launch "$(nxs ros2 --launch-file)"
```

```
publishing nxs/imu_mast/imu  [sensor_msgs/msg/Imu]
time sync imu-mast: ±0.35 ms
```

Verify from a separate shell. `ros2 node list` shows one node per NXS Pod (`/nxs/imu_mast/imu_mast`), and `ros2 topic echo --once /nxs/imu_mast/imu` reads `z ≈ 9.81` with the NXS Pod flat on the bench.

`ros2 launch "$(nxs ros2 --launch-file)"` runs the shipped launch file, a thin wrapper that starts `nxs ros2` reading the declaration at runtime. Compose it into a larger launch tree with `IncludeLaunchDescription`. `ros2 launch` runs the file under the ROS distribution's interpreter, and the file finds an `nxs` installed with pipx by itself. `viz:=true` also starts RViz2 with a config generated from the declaration: one Imu display per NXS Pod, connected to that NXS Pod's `imu` topic. An NXS Pod whose output rows plan no IMU leaves its display empty. It adds a static transform per NXS Pod, so the IMUs and frames appear at once.

The moving element per display is the acceleration arrow. Boxes and axes hold still because the bridge publishes no orientation. Pair it with PlotJuggler (`ros2 run plotjuggler plotjuggler`) to plot every numeric stream:

`nxsd` runs a camera node for each camera link the declaration draws into `ros2.frames` (§5.1), while the link is up. It publishes `/nxs/<port>/<link>/image_raw` and `camera_info` at the link's declared rate. The node is the `nxs_ros2` package's camera node, a C++ program the `ros2` node of `nxs install` builds on the host, one per link. On a Jetson it publishes `rgb8` frames, the capture stack's ISP output whole, and `mono8` for a monochrome sensor (the camera node's `chromacity`, §5.11). On a generic Linux host it publishes `bayer_rggb8` through `libnxs-v4l2.so`, the top 8 bits of each RAW pixel, and `mono8` for a monochrome sensor. Each frame's `header.stamp` comes from the frame's own stamp.

Two hosts on one network publish the same topic names, such as `/nxs/cam0/A/image_raw`. A subscriber takes the messages of both as one stream, and no error says so. Give each host a `ROS_DOMAIN_ID` of its own. Export it before `nxs install`, which records it for `nxsd`, and in each shell that reads the topics.

The daemon runs the drawn camera nodes from boot, each while its link is up (§5.11). The ROS 2 launch adds none. The daemon's node is the package's on every host whose package names a frame library, the node above. It sets `header.stamp` at the exposure, from the frame's stamp and the link's recorded timing (Camera stamps, §5.10).

A camera node publishes `image_raw` alone. The encoded topics come from an encoder drawn on the link (§5.1), whose output drawn into `ros2.frames` runs an encoded node. That node publishes JPEG on `image_raw/compressed` as `sensor_msgs/CompressedImage`. It publishes H.264 on `image_raw/h264` as `foxglove_msgs/CompressedVideo`. The H.264 topic exists where the host's ROS 2 carries `foxglove_msgs`, and SiMa's ROS 2 carries no Foxglove package. An encoded node publishes a frame only while a subscriber takes its topic, and on `image_raw/h264` it starts at a key frame.

Once a second each node publishes its link's health on `/diagnostics`, a `diagnostic_msgs/DiagnosticArray` with one status named `nxs/<port>/<link>`. Its `delivered_fps` value counts the intervals between the stamps of the frames the topics took, over their summed length. A camera at 60 fps reads 60.0 however the host's scheduling spaces their arrival, and a dropped frame lowers it. Its `recoveries` value counts the times the port held the link down and then up again since the node started.

Its `lost` value counts the frames the session never handed the node over the second, by the gaps in the frames' numbers. A node slower than the link loses frames, and the capture goes on. A frame the capture numbers and never hands out, as a Jetson's frame cut short, counts too.

The level is OK while the link delivers and WARN while the port holds the link down, even over a second with no frame. Otherwise it is ERROR over a second in which no frame arrived.

A hold of the link and a stamp that does not advance add no interval. The first frame after a start or a recovery opens a new count, and so does a frame whose stamp did not advance. The first second whose frames add no interval while the link is up publishes no status. If the next second adds no interval either, it reads WARN `frames arrive with no interval to time`. On a silent link the node publishes a status only as its 2 s wait for a frame ends. So a link that falls silent after a second with no status reads ERROR one wait later.

A link whose node follows its camera's controls carries the key `controls` too, `followed` or `not followed` with the reason. A head with no NXS Pod on a SiMa Modalix is such a link. The level is WARN while the camera does not follow its controls and nothing worse stands. The node says the same words in a line at each change, `camera controls: followed`.

A node also checks that its pixels change, from a digest of about 4 KB of each frame. The same digest for one second while the stamps advance is the event `frames repeat`, an ERROR whose message names it. A picture whose sampled bytes all read one value is never one. Nor is a link whose sensor runs a test pattern, from `nxs <camera> set test_pattern=<code>` until a `set` turns it off or the next `up`. The node then ends, and `nxsd` starts the session again on its restart backoff.

**Encoded topics and Foxglove.** The `nxs_ros2` launch serves the topics to Foxglove. The wheel carries the package as source, and the `ros2` node of `nxs install` builds it. Source its setup file, then launch:

```sh
source /opt/ros/<distro>/setup.bash
source "$(nxs ros2 --package)"
ros2 launch nxs_ros2 foxglove.launch.py
```

`nxs ros2 --package` prints the setup file under `~/.local/share/nxs/ros2/<distro>`, and builds the package with colcon first where the install did not. A build runs again only after the tool changes, or after the host's ROS 2 gains or loses `foxglove_msgs` or `foxglove_bridge`. Without what the build needs, it names the missing packages and the `sudo apt install` line.

The launch runs the Foxglove bridge on TCP port 8765, and starts it again when it ends. It runs only where the host's ROS 2 carries `foxglove_bridge`, which SiMa's ROS 2 does not. `port:=<n>` moves the bridge. `nxsd` runs a link's encoder and encoded node while the link is up. So a link that comes up later has its topics at once.

An encoder takes the first hardware row of its host package that the machine's GStreamer holds and that takes the link's session. Else it takes the host's CPU row of its codec. A Jetson's hardware rows are `nvjpegenc` and `nvv4l2h264enc`, and its CPU rows `jpegenc` and `x264enc`. A SiMa Modalix encodes on `jpegenc` and `x264enc`, since its `simaaiencoder` takes no `rgb8` or `mono8` session. `compose` says a CPU row in one line, `enc-cam0-a: h264 composes on the CPU row x264enc of the modalix host, since …`. An encoded frame carries its camera frame's stamp, so its `header.stamp` equals the raw topic's.

On an Orin Nano a 1920x1080 link at 30 fps takes about 33 % of a core in its camera node. The Orin Nano has no video encoder, so its H.264 runs on `x264enc`.

An encoder's parameters sit on its node in the declaration, as `nxs generate --draw` draws it for link A of `cam0`:

```yaml
nodes:
  enc-cam0-a: {type: encoder, parameters: {codec: jpeg}}
connections:
  host.cam0.frames.A: [ros2.frames, enc-cam0-a.frames]
  enc-cam0-a.encoded: [ros2.frames]
```

`codec` is `auto`, `h264` or `jpeg`, and `auto` takes the host's first hardware row that takes the session. `jpeg_quality` runs from 1 to 100, 85 by default. `bitrate` is the H.264 rate in kbit/s. Its default, 0, takes an eighth of a bit per pixel at the link's rate. The encoder encodes at the link's own rate.

**Camera parameters.** Each camera node under `nxsd` carries its camera link's rows as ROS 2 parameters. Under `nxs-camera` no row carries a value, so its nodes declare none. List them, and read a row's unit and range in effect:

```sh
ros2 param list /cam0_A
ros2 param describe /cam0_A exposure
```

The rows are the ones `nxs describe cam0/A --json` reports under `report.rows` ([Interface Description §9.2](../nxs-host-interface/)). A row with no value is not declared, so an IMX900 link's node carries ten rows, with no `csi_clock`. An off/on row is a boolean, and a row of named values a string. A row's value is the one the node's describe read. The node reads the rows again when the tool writes the link's capture record. Foxglove's Parameters panel shows the same rows and takes a set.

`ros2 param set /cam0_A gain 6000` runs `nxs cam0/A set gain=6000`. A set the tool takes prints `Set parameter successful` alone. A refusal prints the tool's line after `Setting parameter failed:`. A set lasts until the next `nxs compose`, which brings back the declared values. The rows that no run of the tool sets are read-only, and their description names what sets them. Those are `trigger`, `line_time`, `stream`, `part` and `trigger_offset`.

A set takes one camera row at a time, since the camera keeps each row the tool sets. A batch of more than one camera row is refused before any set, such as an atomic set of `gain` and `exposure`. Its reason reads `cam0/A: set gain and exposure one at a time: the camera keeps each row it takes`. A batch that names one row twice is refused too, and its reason reads `cam0/A: gain is set twice in one batch: the camera keeps each row it takes`.

A whole value in another type than the row's is taken, so `ros2 param set /cam0_A fps 20` sets 20 fps. Within a second the parameter holds the row's own type again, `20.0`. A value past the row's range is refused in the other type too. `ros2 param set /cam0_A black_level 5000.0` reads `cam0/A: black_level takes 0..1023, not 5000`.

`auto_exposure` is a row of the host's image processor at each camera link, `off` or `on`. With it off, `exposure` and `gain` take a set and keep it. With it on, the loop sets both on every frame, and a set of either is refused in one line that names the loop's owner. Turn it off from the tool or from ROS 2:

```sh
nxs cam0/A set auto_exposure=off
ros2 param set /cam0_A auto_exposure false
```

The choice stays through a bring-up of the port, and the next `nxs compose` hands the link back to the loop. A synced pair's follower refuses the row whatever its value and names link A's `set`. On a link no loop runs on, `off` is the case already and `on` is refused.

On a link the NXS Hub's declared `gain` and `exposure` hold in free run, a `set` of `exposure` moves its capture record's window. Its second line reads `cam0/A: exposure <us> us held in the link's capture record, whose locked session keeps it`. The next `nxs compose` brings back the declared window.

`fps` takes a set from ROS 2, and the camera node keeps running. On a Jetson the capture session follows a new rate on the running stream within a frame, with no reopen. So do the exposure and the gain while `auto_exposure` is off.

The frames and their time stamps carry the new rate, and the stream goes on stating the rate of its bring-up. After `nxs cam0/A set fps=20` on a link that came up at 30, `nxssrc` still names `framerate=30/1` in its caps. An AVI recorded then plays 1.5 times too fast, and a bare `.h264` file is marked 30. An MP4 and an MKV play right, since they keep each frame's time.

For a stream that states the rate it runs, write `fps: 20` into the camera node's `parameters` and run `nxs compose`. It asks for no reboot.

The cameras of a port and the samples of its NXS Pods share one I²C bus. On a Jetson, auto exposure takes most of that bus while it changes two cameras at 30 fps with each frame. An IMU at 200 Hz or more loses some samples then. That lasts for some seconds after both cameras start, and it can come again when the light changes. Beside two cameras at 30 fps an IMU at 100 Hz loses none. A faster camera leaves the IMU less room.

On a Jetson, `cam0` and `cam1` share one I²C controller, so four cameras on two NXS Hubs take twice as much of it. While all four change their exposure at 30 fps, an IMU at 100 Hz can lose samples too, and the exposures settle more slowly. This is calculated, not measured. A fixed exposure takes none of the bus.

The ROS 2 bridge logs each gap as `<nxs-pod>: <n> samples lost (seq <first> to <last>)`. A program reads the count from `lost_samples` in Python and `nxs_stream_lost` in C.

`sample_rate: 100` on the IMU's Click or a fixed exposure leaves the bus more time. `auto_exposure=off` holds the exposure until the next `nxs compose`. The NXS Hub's declared `gain` and `exposure` hold it for good.

The `mode` parameter lists the modes a set takes, the ones the generation holds an image of. A `mode` set runs the port's bring-up at the new mode, so every camera node of the port starts again and declares it. The other link's stream stops too, for about 47 s on a Jetson pair.

A set of the mode the link runs answers `Set parameter successful` and runs no bring-up, so the nodes run on. A mode the port's boot table holds no row for is refused with the tool's line and the sets of the modes it holds. A name that is no mode is refused with the link's modes. The tool's lines of a `mode` set go to the file the node names in its line `parameters: <port>/<link> set mode=<mode> runs detached, its lines in <path>`. On a host whose nodes leave out `ros2` no camera node runs, so the tool is the one surface of a link's parameters.

**The tuning layout.** The `nxs_ros2` package installs a Foxglove layout beside its launch file. It opens an Image panel on `/nxs/cam0/A/image_raw/compressed` and one on `/nxs/cam0/B/image_raw/compressed`, the topics of a JPEG encoder drawn on each link. A Parameters panel and a plot of each link's `delivered_fps` from `/diagnostics` sit beside them. Print its path with the package's setup file sourced:

```sh
ls "$(ros2 pkg prefix nxs_ros2)/share/nxs_ros2/launch/foxglove-tune.json"
```

Copy the file to the computer that runs Foxglove, and import it from Foxglove's layout menu. On a port other than `cam0`, point the Image panels at its topics.

`nxsd` starts each drawn process the same way. One that ends after its first frame starts again at once while its link is up. A start that ends by itself before its first frame, or opens nothing in 65.535 s, is tried once more at once. After the second such start it waits until its link comes up again, and says so, `cam0/ros2-cam0-A: ended 2 times before it counted a frame: it waits for its resource or a need to rise`. An `nxs up` of its port brings the link up again.

A process the current generation does not draw, or whose link goes down, takes SIGTERM, and SIGKILL 8.192 s later. Both signals reach every process it started, so a camera node ends with its start. A process whose command line or bounds a new generation changes ends the same way, and its new line starts once it ended.

The nodes read a link's calibration from `/etc/aliensense/camera_info/<port>_<link>.yaml`, the camera\_info\_manager layout, and publish an uncalibrated `camera_info` without the file.

The topics publish reliable. `camera_info` and the JPEG stream ride at the link's rate, and a raw 1080p stream's delivered rate is the middleware's.

The same frames reach a program without ROS. In Python they come through `nxs.camera.frames(port, link)`, an iterator of arrays of the published frame, HxWx3 for `rgb8`. Each frame is the caller's own copy, so a frame it holds stays whole while the next one lands. Each carries its `encoding`, `rgb8` on a Jetson, and the frame's stamp, and the iterator needs numpy.

The iterator attaches to the link's owner, `nxsd`'s camera node or the one `nxs-camera` starts, and takes copies (§4.11). No session opens in the script. It waits with no bound of its own while the owner serves no frame, and says one line a wait. A link nobody serves raises `RuntimeError` with `cam0/A: no owner serves the link's frames: where the declaration draws the link's camera node, start nxsd, or run nxs-camera cam0 A where nxsd is stopped`. A refused attach raises `RuntimeError` in the refusal's line, and the iterator never opens the link alone.

On a SiMa Modalix the iterator attaches the same way and switches no gate.

In C++ they come through `nxs::cam::Frames(port, link)` from `libnxs`, after `nxs_frames_load` loads the host's frame library. `nxs_frames_attach(port, link, memory, err)` takes a seat on the frames a link's owner serves instead ([Interface Description §9.2](../nxs-host-interface/)). On a SiMa Modalix only `nxssrc` and the tool's delivery count start alone behind the port's gate, and a program on `nxs::cam::Frames` does not.

The camera node is a complete program over these calls, `nxs/ros2/nxs_ros2/src/CameraNode.cpp` in the wheel. Each frame is the platform's device buffer with the sensor's timestamp, exposure and gain for that frame. On Jetson the buffer is a dmabuf of an NV12 buffer, mapped into CUDA or the GPU without a copy. On a synced pair's link the session runs the link's part as the other consumers do. A follower's or a locked link's loop is held at its gain, with the ISP's digital gain at unity and its filters off.

`nxs::cam::Frames` reads the link's record through `nxs_capture_of` and opens the session through `nxs_frames_open`, in the format its third argument names, `NXS_FRAME_MONO8` by default. The record carries the link's part in a synced pair as keys the host's frame library reads. So every program opens a pair's link in its part. The record's lines are in `nxs_capture.text`, and their keys are the host's frame library's.

A follower's session opens with its loop held at 0 dB. The executor's tick in `nxsd` copies the leader's gain to it within half a second.

`nxs_capture_timing_of` reads a triggered link's frame timing. `readout_delay_ns` is the delay from the exposure's end to the first valid line, from the personality's fast-trigger chart at the line the link runs. A frame's exposure therefore ended at `timestamp_ns` less that delay. `exposure_offset_ns` is what the sensor adds to the pulse's low time. The record states no exposure, since the NXS Hub's datasheet states no pulse width, and the stack's `exposure_ns` under the trigger is the inert shutter's. Every field is zero on a free-running link.

The session delivers through the capture stack's own stream: on JetPack 7.2.1 every frame the stack captures reaches it at the link's rate. `timestamp_ns` is the sensor's start of frame on `CLOCK_MONOTONIC`. The library places the capture stack's counter stamp on the host clock as the frame comes to hand. A frame goes out with its capture's stamps, exposure and gain, or not at all where the capture failed or its report was lost. `nxs_frame_copy` copies the whole frame out of its buffer, for a program that reads pixels on the CPU. On a Jetson a session opened in `NXS_FRAME_RGB8` hands RGB8, and one in `NXS_FRAME_MONO8` the luma plane.

On a Jetson a session's open or close on the port's other link costs the link one frame, two at most, that no session captures. Its capture ids run on, and its stamps step two periods. The frames the stack captures meanwhile come up to 150 ms late. A pause on the other link costs it none.

The nxs wheel carries `libnxs.so` with its headers under `nxs/_lib/`, and the personality and camera family wheels `libnxs-pod.so` and `libnxs-camera.so` with theirs. `libnxs-pod.so` is the client of the NXS Device Interface, which reaches an NXS Pod and a camera door. `libnxs-camera.so` runs the port's camera blocks. Each host's frame library rides in its host package's wheel, under the directory of its machine. The Jetson's is `aliensense_nxs_jetson/jetson/aarch64/libnxs-argus.so`, which `nxs install` lays from the build of the running release under `aarch64/<release>/`, and the Modalix's `aliensense_nxs_modalix/modalix/aarch64/libnxs-modalix.so`. A generic Linux host's is `aliensense_nxs_linux/linux/<machine>/libnxs-v4l2.so`, for `x86_64` and `aarch64`.

A program passes `nxs_frames_load` the path the host package states, its `library_path()`, and the host's data directory. The data directory is NULL on a Jetson and a generic Linux host. On a Modalix it is the directory of the cameras' tuning files, which `nxs up` writes:

```cpp
#include <redbrain/nxs/Frames.h>

// argv[1]: the frame library's path. A Jetson's library reads no data directory.
if (const int rc = nxs_frames_load(argv[1], NULL); rc != 0) {
    return -rc;   // ENOENT: no library at the path; ENOEXEC: a file that does not load
}
nxs::cam::Frames frames("cam0", "A", NXS_FRAME_RGB8);
if (frames.error() != 0) {
    return frames.error();   // ENOENT: the link is not up; ENOTSUP: no frame library loaded; EINVAL: a record the library cannot read
}
nxs_frame f{};
while (frames.next(f) == 0) {
    use(f.fd, f.width, f.height, f.pitch, f.timestamp_ns, f.exposure_ns, f.gain);
    frames.release(f);   // the buffer is the session's again
}
```

```sh
NXS_LIB="$(python3 -c 'import os, nxs._libnxs as l; print(os.path.dirname(l.library_path()))')"
FRAMES="$(python3 -c 'from aliensense_nxs_jetson.jetson.jetson_frames import library_path; print(library_path())')"
g++ -std=c++20 -I"$NXS_LIB/include" main.cpp -L"$NXS_LIB" -lnxs -Wl,-rpath,"$NXS_LIB" -o main
LD_LIBRARY_PATH="$NXS_LIB" ./main "$FRAMES"
```

The two `python3` lines run in the Python that holds the tool and the host package. On a Modalix the path and the directory come from `aliensense_nxs_modalix.modalix.sima_frames`, its `library_path()` and its `tuning_dir()`. On a generic Linux host it comes from `aliensense_nxs_linux.linux.linux`, and the program opens in `NXS_FRAME_BAYER_RGGB8`. A library the host's wheel does not carry is a bare name, which the dynamic linker resolves through `LD_LIBRARY_PATH`.

A Modalix session sets the camera's V4L2 controls, with no bus and no graph call. A program that opens a camera block itself first loads the runner libraries of the port's blocks. It calls `nxs_runners_load` with the path of `libnxs-pod.so`, which `nxs.personality.description_pod.library_path()` states, and with the path of `libnxs-camera.so` beside it. Without them `libnxs` refuses the graph call with `-ENOTSUP`, the block and its runner kind named.

A program that calls `nxs_device_*`, `nxs_door_*` or `nxs_cyphal_*` includes `nxs_device.h` and links `-lnxs-pod` beside `-lnxs`. A program that calls `nxs_camera_*` includes `nxs_camera.h` and links `-lnxs-camera` beside `-lnxs`.

A frame is the program's until `frames.release(f)` or the session's end, and its buffer stays whole while later frames land in the others. The session hands out its record's `frames_depth` of frames at once. `next` returns `-EAGAIN` while the program holds that many. On a Jetson the session's own thread goes on taking the link's frames meanwhile. The program loses each frame a newer one replaced, and the lost frames' indices are skipped. A session's first frame is a capture after its open.

A program away longer than eight frame periods gets no frame captured before its next `next`, a frame the session took before it left included.

A session opens on the record `up` wrote for the link, so the link must be up. Its keys are the host's frame library's. On a Jetson they are the capture node, the mode, the geometry, the rate and the exposure window. On a generic Linux host they are the capture node, the geometry and the mode's bit depth. On a synced pair's link they include its part in the pair's exposure and gain.

On a frame-synced pair of one camera kind with an NXS Pod on each link, link A's capture session decides the pair's gain. Link B's runs with its exposure loop locked, so the two cameras run one exposure and one gain. The declaration's value connection, `camera-cam0-a.gain: [camera-cam0-b.gain_in]`, carries A's gain to B. The executor's tick in `nxsd` reads A's gain row on its camera door each look, every half second, while both links are up. It commits the value to B's gain row in millidecibels when B's gain differs, and B's NXS Pod applies it under the sensor's register hold. A pair of an NXS Pod and a bare head takes no copy, since their gains take two NXS Pods.

A `set` of `gain` on the pair is refused while A's loop runs. With `nxs cam0/A set auto_exposure=off`, a set of A's `gain` is the pair's, and the tick copies it to B. A set of B's `gain` is refused either way. While A's loop runs, its line names A's `auto_exposure=off`, then a set of A's `gain`. Once that loop is off, it names the set of A's `gain` alone.

On a SiMa Modalix link B's session opens with its writer held. The writer writes neither the exposure nor the gain, so the tick is the one source of B's gain. On a colour link B, SiMa's 3A follows B's door, and its asks for B are dropped.

```d2 title="A synced pair: the NXS Hub's trigger, the leader's gain and the executor's copy of it"
# A frame-synced pair of one camera kind: the NXS Hub's trigger, the leader's
# exposure and gain, and the executor's copy of it along the value connection
# (Integration & Operation Manual §5.10 and §5.11).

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
  step: {style: {fill: "#ffffff"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 14; border-radius: 6}}
  result: {style: {fill: "#d9efd9"; stroke: "#2f7d3a"; stroke-width: 3; font-size: 15; bold: true}}
  group: {style: {fill: "#fafafa"; stroke: "#999"; font-size: 18}}
}

hub: "NXS Hub\nframe-sync generator: one trigger pulse per frame" {class: hw}

a: "Link A, the leader" {
  class: group
  direction: down
  head: "head A\nexposure: the pulse's low time" {class: hw}
  session: "A's capture session\ndecides the pair's gain" {class: open}
  head -> session
}

b: "Link B, the follower" {
  class: group
  direction: down
  head: "head B\nexposure: the same pulse" {class: hw}
  session: "B's capture session\nits loop locked, opened at 0 dB" {class: open}
  head -> session
}

daemon: "the executor's tick in nxsd\ncopies A's gain to B's gain_in each look\nwhen B's own gain differs" {class: step}
file: "the port Context\nA's gain and B's in their slices" {class: data}
status: "nxs describe cam0" {class: result}

hub -> a.head: "trigger"
hub -> b.head: "trigger"
a.session -> daemon: "gain"
daemon -> b.head: "gain"
a.session -> file: "the status pass reads it"
b.session -> file: "the status pass reads it"
file -> status
```

The camera nodes open each link that way, and `nxs.camera.frames` takes their frames. They run without ISP digital gain, noise reduction or edge enhancement, and with each link's own white balance. Link B's session starts locked at 0 dB, and the next look copies A's gain to it.

A pipeline of your own on link B locks its loop the same way, with `aelock=true gainrange="G G" ispdigitalgainrange="1 1" tnr-mode=0 ee-mode=0` on `nvarguscamerasrc` and G = 10^(gain\_db/20). Otherwise its loop moves B's gain away from the pair's. Where the file names no gain, G is 1 and B's head runs 0 dB until `nxsd` copies A's gain a frame later.

```sh
ros2 launch "$(nxs ros2 --launch-file)" viz:=true stamp:=synced
```

One `Ctrl+C`, or `kill -INT` on the launch process, stops the whole tree: bridge processes, RViz and transforms. It releases the per-target run locks, and an immediate relaunch starts cleanly.

The bridge itself has no visualization dependencies. `rviz2`, `imu_tools` and PlotJuggler are distro packages on the operator's side, and a headless install runs the bridge without them. `viz` stays `false` there.

The auto-map, by descriptor semantic:

| Semantics | Message | Topic | Conversion |
|---|---|---|---|
| accel + gyro triads | `sensor_msgs/Imu` | `imu` | none (already m/s², rad/s), no orientation |
| mag triad | `sensor_msgs/MagneticField` | `mag` | none (tesla) |
| temperature | `sensor_msgs/Temperature` | `temperature` | kelvin to °C |
| pressure | `sensor_msgs/FluidPressure` | `pressure` | none (pascal) |
| lat+lon+alt (+ accuracies, `fix_type`) | `sensor_msgs/NavSatFix` | `fix` | rad to deg, accuracy² to diagonal covariance, fix type to status |
| vel N/E/D | `geometry_msgs/TwistStamped` | `vel` | NED to ENU: (east, north, −down) |
| anything else numeric | `std_msgs/Float64` | `<field name>` | none |
| string fields | `std_msgs/String` | `<field name>` | CR/LF stripped |

Conventions:

**Timestamps.** By default (`--stamp synced`) `header.stamp` is the sample's acquisition time projected into host time via the device's two-way sync surface (Interface Description §6.8). The launch banner prints each NXS Pod's error bound (§5.7). `--stamp device` publishes the raw device clock, µs since boot, not host time. `--stamp arrival` stamps on receipt. Before the first sync observation the bridge stamps on arrival and warns once.

`--stamp itow` builds `header.stamp` from a GNSS NXS Pod's own solution epoch, its time-of-week field resolved to UTC against the host clock. It works on NXS Pods whose descriptors carry the GNSS epoch semantics (Interface Description §6.6). `nxs ros2 --plan` marks those NXS Pods epoch-capable. A message without a time-solved fix falls back to the synced projection with one warning. This mode requires an NTP- or PTP-disciplined host clock. The host resolves the GPS week, every non-GNSS topic still carries host-projected stamps, and a fallback transition steps `header.stamp` by the host-to-GNSS clock offset.

**Camera stamps.** The camera node stamps a frame at its exposure. Under the NXS Hub's trigger the stamp is the exposure's end: the sensor's start of frame less the link's recorded readout delay. On a free-running link it is the middle of the exposure: the start of frame less half the capture stack's exposure. The C++ frame API's `timestamp_ns` is the sensor's start of frame on the host's monotonic clock. The NXS Pod stamps land on the same host time, so frames and samples compare on one axis, within the NXS Pod's sync bound. Where a sensor chip filters its signal, a sample's value describes a moment earlier than its stamp, and the stamp does not subtract that delay.

The start of frame is the capture hardware's own stamp of the frame's first packet, taken per virtual channel. No software in the path moves it. A pair under the NXS Hub's trigger therefore carries equal stamps within the trigger's skew of a few microseconds. The stamps alone tell a synced pair from a free-running one.

**QoS.** The sensor-data profile, best-effort. Subscribe with matching QoS. `ros2 topic echo` adapts automatically.

**GNSS validity.** No `NavSatFix` publishes until latitude, longitude and altitude are all present. A fix-type below fix threshold publishes `status: -1` (NO\_FIX) with NaN position, never zeros, and suppresses `vel`. Covariance is the accuracy fields squared (`COVARIANCE_TYPE_DIAGONAL_KNOWN`). Altitude is MSL, with any ellipsoidal height on its own `<field>` topic.

**Frames.** The vectors of an IMU and a magnetometer come in the axes the NXS Pod's `orientation` gives them (§4.9). With one set they are the vehicle's. The static TF of the `frame_id` then states where the sensor sits, and no rotation. With none they are the sensor's own, and the TF states the mounting rotation as well. A mounting that is none of the 24 rotations goes into the TF whole, with no `orientation` set. A rotation stated in both places applies twice, and nothing warns of it.

`viz:=true` seeds a transform per NXS Pod for the bench, with no rotation. `frame_id` is the sanitized NXS Pod name, with a suite or `--pod`, or the personality name, ad-hoc. `--frame-id` overrides it for a single device.

`--hz N` thins each NXS Pod's stream as in §4.2. `--topic-base` moves the namespace root. `--map FILE` replaces the auto-map with explicit `{message, topic, mapping, constants}` blocks for the rare custom contract, on a single device only.

### 5.11 Camera ports: declare, compose

Handle a coax, a flat cable or a camera head only without power. Take out every NXS Hub's supply, shut the host down and take out its supply (§2.3). Afterwards the host's supply goes in first, and every NXS Hub's once the host has started. Where this section tells what a pulled or plugged cable does, it describes a cable that fails or comes loose.

The model follows NixOS: you declare, the tool realizes, nothing is configured by hand. `suite.yaml` is the declaration (`configuration.nix`). `nxs generate` writes a report of what answered and seeds a first declaration (`nixos-generate-config`). `nxs compose` realizes the declaration idempotently and prints what it changed (`nixos-rebuild switch`, and `--dry-run` is `dry-activate`). The assets' images are derivations the NXS Pod and the executor on the host run with parameters. A saved declaration reproduces the rig on another host with the same wheel and assets.

No action writes the declaration behind your back: `run upload`, `set` and `up` never touch it. You edit it, or `nxs generate --freeze` writes the running values of the Clicks into it.

A camera port is declared in five nodes and realized in one command. The NXS Hub's `csi` connector joins the host's connector with one line. That cable carries the CSI lanes, the I²C bus and the reset line. The NXS Pod's `ser` connector joins link A's serializer, whose `gmsl` feeds link A. The camera's `csi` connector joins the NXS Pod's `head`. The deserializer window and the virtual channel follow the NXS Hub personality's program, link A on channel 1 and B on channel 0.

On `cam0`, which carries two lanes, the NXS Hub's output states `csi_lanes: 2` to match. The bus is the host's fact for the connector's name, and the NXS Pod's connection is its camera chain. Two more nodes draw the link's topics, the `ros2` node and the link's encoder (§5.1).

```yaml
nxs: "1.4"
nodes:
  host: {type: jetson}
  nxs-hub-cam0:
    type: 'maxim,max96792a'
    parameters: {csi_lanes: 2}
  nxs-pod-cam0-a:
    type: nxs-pod
    parameters: {alias: 0x32, door: 0x33}
  ser-cam0-a: {type: 'maxim,max96793'}
  camera-cam0-a:
    type: 'framos,imx900'
    parameters: {mode: mode6_1920x1080_raw10}
  ros2: {type: ros2}
  enc-cam0-a: {type: encoder, parameters: {codec: jpeg}}
connections:
  nxs-hub-cam0.csi: [host.cam0]
  nxs-pod-cam0-a.ser: [ser-cam0-a.csi]
  ser-cam0-a.gmsl: [nxs-hub-cam0.gmsl.A]
  camera-cam0-a.csi: [nxs-pod-cam0-a.head]
  host.cam0.frames.A: [ros2.frames, enc-cam0-a.frames]
  enc-cam0-a.encoded: [ros2.frames]
```

`nxs compose` judges the declared ports by the laws `nxs describe` runs (§5.8), once the host's own files are in place. It leaves out the findings against the booted tree, which each port's `boot_table` entry writes. A port whose NXS Hub the kernel drives is not one of them, and `nxs describe` names its findings. A finding ends the run before anything compiles. It prints as `nxs describe` prints it, the key and the fact on one line and each alternative under it, and the run exits 1.

`nxs compose` is one derivation. It compiles each owned port's graph image from the declaration, the assets' images and the host's description. Each entry of the host's program is a step of the image's schedules, beside the NXS Hub's and the NXS Pods' steps. `compose` records the images as a generation, then activates the generation by running the schedules. At boot, on a `compose` it serves and after an NXS Hub power cycle, `nxsd` compiles nothing: it runs the generation `compose` recorded.

The run prints one line per thing it changed, in this order, before the NXS Pod lines of §5.2:

* the declaration's directory, made once for the `i2c` group: `declaration directory /etc/aliensense`
* the host's camera buses, on a host that boots none: `host: camera bus mux installed under aliensense_gen (FDT …)` on a Jetson. The run ends `host: reboot needed`, exit 3, before any port, with or without a declaration
* a frame sync declared at a new rate. The port's bring-up on the new generation counts it, and `compose` counts nothing of its own. `compose` prints that bring-up's verdict, and links that fall short end the run on the refusal, exit 1
* each port's schedules, through the daemon when it runs, else here. Its `up` schedule holds the bus rules, the NXS Hub's and the NXS Pods' steps and the boot table. The capture stack's configuration and the delivery check follow
* the host's own schedule for a port an NXS Module's NXS Hub feeds, always here, with no bus step
* the firmware of an NXS Pod pinned to another build, pushed in its schedule before its convergence: `cam0/A: NXS Pod nxs-pod-cam0-a runs v1.1.0-2-gabcdef1, pushing v1.2.0-0-gdef5678 ... ok`
* each NXS Pod's personality, the schedule's convergence: `cam0/A: NXS Pod nxs-pod-cam0-a holds Imx335, uploading imx900 ... ok`. The declaration is the truth, and the schedule brings the NXS Pod to it
* the NXS Pods no port reaches, each brought to the declaration after the ports in the declaration's order
* the port's boot table: a table the running boot lacks is the run's root step, `cam0: <files> hold another boot table than the generation's`, taken through `sudo`. The line names each file the table changes, `holds` after one file. A table that changed ends the run on `cam0: reboot needed`, exit 3, before the port's links come up. A table the running boot already carries prints no line and asks for no reboot

Where the run ends on `reboot needed`, reboot before `nxs up` or another command starts a camera port. On a host with two camera ports, a start in between can leave both down after the reboot. `nxs compose` and one more reboot bring them back.

```d2 title="What nxs compose does, in order, and the exits it takes"
# What `nxs compose` does, in order, and the exits it takes (Integration &
# Operation Manual §5.2 and §5.11).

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
  step: {style: {fill: "#ffffff"; stroke: "#3b5f8a"; stroke-width: 2; font-size: 14; border-radius: 6}}
  result: {style: {fill: "#d9efd9"; stroke: "#2f7d3a"; stroke-width: 3; font-size: 15; bold: true}}
  exit: {style: {fill: "#f8d7d7"; stroke: "#a13a3a"; stroke-width: 2; font-size: 14; border-radius: 6}}
  group: {style: {fill: "#fafafa"; stroke: "#999"; font-size: 18}}
}

declaration: "suite.yaml\nthe declaration" {class: data}

judge: "Judge the declared ports\nby the laws nxs describe runs" {class: step}
finding: "A finding\nexit 1" {class: exit}

host: "The host\n/etc/aliensense, the declaration's directory" {class: step}
mux: "camera bus mux on a host that boots none\nhost: reboot needed · exit 3" {class: exit}

compile: "Compile each owned port's graph image\nthe host's programs inside" {class: step}
record: "Record generation N\n/var/lib/aliensense/generations with the shared store,\nelse ~/.local/state/nxs/generations" {class: data}

activate: "Activate: each port's schedules\nthrough nxsd when it runs, else here" {
  class: group
  direction: down
  setup: "host setup\nbus rules · host files · boot table" {class: step}
  reboot: "a table that changed\n<port>: reboot needed · exit 3\nbefore the links come up" {class: exit}
  pods: "the NXS Hub's and the NXS Pods' steps\nflash a pinned NXS Pod, then converge it" {class: step}
  stack: "host up · host status\ntuning · capture stack · frame count" {class: step}
  refused: "a refused port keeps its verdict\nthe NXS Pods follow" {class: exit}
  setup -> reboot
  setup -> pods -> stack
  stack -> refused
}

pods: "NXS Pods of §5.2, per NXS Pod in a fixed order" {
  class: group
  direction: down
  mlink: "open the management link\ncheck the serial, cross-link identity" {class: step}
  fw: "flash firmware where pinned\n(an NXS Pod in a schedule flashes there)" {class: step}
  node: "commission the node-ID on every CAN link" {class: step}
  panel: "converge the personality panel" {class: step}
  rows: "commit the NXS Pod's own declared parameters\nthrough its NXS Pod door and keep them" {class: step}
  mlink -> fw -> node -> panel -> rows
}

done: "exit 0\nconverged, or one line per thing changed\nexit 1 while a port stays down" {class: result}

declaration -> host
host -> mux
host -> judge
judge -> finding
judge -> compile
compile -> record
record -> activate.setup
activate.stack -> pods.mlink
pods.rows -> done
```

A running `nxsd` of another build than the tool refuses its request in one line, `nxsd runs build <old> and this tool build <new>`. `nxs install` stands under it, and the command exits 2. `nxs install` restarts `nxsd` on the installed tool (§1), and `compose` then runs through it. The tool records the generation and hands `nxsd` its number over the socket. `nxsd` activates it and brings up each port whose image moved, and `compose` ends each port on its line, `cam0: up, generation 7`.

Where the new generation changed a port's image, `nxsd` ends a bring-up of the port in hand at its next step. It then brings the port up on the new image. A port whose image did not move runs nothing, unless its last bring-up was refused. `nxs compose` then runs it once more and says how it goes. A port already up on the new image in this boot is taken as it runs, with no bring-up.

Where the refused port is refused again, `nxs compose` still ends 0, since that failure is older than the command. A port whose link a program holds is left with that program's line. A port the host's own step refused is left beside a port that runs, since that step may stop the other's streams. Its line names `nxs up <port>`.

A restart of `nxsd` writes nothing to a running port. The new daemon takes each port as it runs, and brings up only a port that is down or runs another image.

`nxsd` loads the current generation at its start. A generation whose declaration this release refuses opens no port, and the journal says the refusal in one line, `nxsd: <refusal>`. `nxsd` still serves the `compose` that records the next generation.

A port whose camera bus does not open stays closed, and the journal says why, `/dev/i2c-cam0 does not open: No such file or directory, so it is not opened`. `nxsd` serves the other ports. A `compose` that meets such a port prints the same line and brings the other ports up. It exits 1, or 3 where another port asks for the reboot. `nxs up cam0` then ends 1 on `/dev/i2c-cam0 does not open: No such file or directory`, with `ls -l /dev/i2c-cam0` under it.

A `compose` whose generation moves no port's image brings up only a port whose last bring-up stopped for a reboot. It also returns a link that runs a row a `set mode=` chose to its declared row. Every other port runs on as it runs. A `compose` that records a new generation brings each port up at its declared rows, and a row a `set` left gives way.

Each link's capture file names the frame library where the `compose` found it in the installed host package. After the host package is installed at another path, `nxsd` refuses the port at its start, and `nxs up` refuses it too. The line is `cam0: its capture file names the frame library <path>, and the installed jetson package lays <path>`, with `nxs compose` under it. `nxs install` prints the same line where its host package moved, and the next `nxs compose` writes the file again. Before a reboot a `compose` asked for, `nxs install` judges the generation that reboot runs.

While `nxsd` runs a port, `nxs up <port>` runs the image the port was handed last. That is the generation's image, its image of the row a `set mode=` chose, or the image a `set` of `sync_source` or `sync_fps` composed. `set mode=<row>` runs the generation's image of that row. A row the generation holds no image of is refused with `nxs compose` under it. On a port that runs, an `up` of one link, `nxs up cam0/A`, runs that link's join alone. Without `nxsd` the tool holds the ports itself and runs the generation's image of the row a `set mode=` chose, else its own.

Where a bring-up by `nxsd` stops, `nxs describe <port>` reads `cam0: the last bring-up by nxsd stopped 12 s ago: <reason>` with `nxs compose` under it. Each link reads `down (<reason>), parked: nxs up cam0`, and `nxsd` runs no camera node on a link that is not up. Where the NXS Hub does not answer, the reason is `the NXS Hub does not answer`, and `describe` ends with what to check. It then says nothing of the NXS Pods and cameras behind the NXS Hub, which nobody can judge. `nxs describe <node>` of one of them ends in the same lines.

`compose` waits for the daemon's bring-up of each port it moved, inside its request. It prints what each schedule changed as the daemon's run says it, the same lines a run without `nxsd` prints. A flash or an upload prints its line where a later step of the schedule fails too.

An NXS Pod's convergence is a step of its port's schedule. The `CAMERA` socket holds the declared image where the CRC-32 it serves in `STORE_CRC` is the one the graph image names. After an assets update the line reads `holds another image of imx900, uploading imx900`. A socket holding an image of another format version is uploaded over, `holds an image of another format version, uploading imx900`. A sealed image whose key is not the one the NXS Pod's firmware holds is refused before a byte goes, `imx900 is sealed with the release key, and the NXS Pod's firmware holds the development key`. An NXS Module's SCHEDULE-kind socket takes its graph image the same way, and its IMAGE sockets take the images that graph image names.

A socket holding a personality this firmware does not run is uploaded over too, `holds Imx900, which this firmware does not run, uploading imx900`. So is an NXS Pod that serves no `STORE_CRC`, whose cells read 0. The upload replaces the image the socket held, so the store keeps one image per socket. The declared image itself, refused by the NXS Pod, is not uploaded again: the compose ends in the NXS Pod's refusal.

A store with no room beside the image it replaces reads `no room beside the image it replaces, emptying its camera socket first`, and the upload lands in the emptied socket. An NXS Pod that refuses the upload, or does not answer, stops its port's schedule with that fact.

A delete empties one socket and moves no other image, so a schedule finds the cam personality in the `CAMERA` socket on every run.

A port up on its generation's image is left as it runs. An NXS Hub silent for 1 s, as in a power cycle, makes its port's bring-up due. That bring-up maps the aliases again. An NXS Pod whose own reads stay silent for 8 s makes its link's join due. A port whose image changed comes up again. A rate, the exposure, the gain, the sync, the lanes, a link's sensor or mode, a personality's build or a firmware pin each changes it.

A port whose bring-up refused keeps its verdict. Once the entry that maps the aliases ran, its NXS Pods answer at their aliases.

A port that `nxs down cam0` parked stays parked under a `compose` that leaves its image as it is. `nxs up cam0` brings it up.

A port whose bring-up stops short ends on `cam0: the bring-up stopped: <report>`, exit 1. A port whose bring-up needs a reboot ends the run with its lines and `<port>: reboot needed`, exit 3. Every step asks for root through `sudo` when it needs it, at a terminal, and says which file it writes. The tool refuses to run under `sudo`.

`nxs up`, `nxs <port> run up` and a set that brings a port up take the port's root step the same way. They end 3 once it is done, 4 where it is printed and 1 where it fails. A `mode` set whose own bring-up ends 3 or 4 keeps its row, and a printed command installs that row's boot table. The port comes up at that row after the reboot, unless an `nxs compose` that ended on `host: reboot needed` asked for it.

A set whose own bring-up fails brings the port up again at the mode it ran before, and it keeps no row. Where that mode's own boot table differs, the set takes that root step too and ends 3 once it is done.

Under `nxsd` a bring-up goes on when Ctrl-C or a lost session ends its command. A set whose bring-up then ends well keeps its row. One whose bring-up fails brings the port up again at the mode it ran before. Where no `nxsd` runs, a set that Ctrl-C ends during its bring-up keeps no row. It brings the port up again at the mode it ran before.

A set that ends at the prompt of its root step keeps no row, and its port stays down. The modes of a port share one boot table, so `nxs up cam0` asks for that step again and ends on `cam0: reboot needed`. After the reboot the port comes up at the mode it ran before.

`nxs compose --dry-run` prints the plan and writes nothing, to no file, no device and no daemon. It reads the declaration, the assets and the booted tree. With `--out` it reads no device.

It also reads each NXS Pod whose sockets a compose would change, and says what it would erase or replace there. An NXS Pod behind a port that is not up does not answer. The plan then says what the compose does to the socket and that its content is not known. `--pod` narrows both to one NXS Pod.

The plan names the generation it would record, or the one it leaves standing. It then names each port's graph image by its size and the first 16 hex digits of its SHA-256, `cam0: graph image <n> B, sha256 <hex>`. A line a node's plan states comes first, as an encoder row this machine's GStreamer lacks. Where a port's boot table would change, the plan exits 0, and the run itself installs the table and ends on `cam0: reboot needed`.

A generation holds the declaration and its report, each port's graph image, and the personalities, firmware and models it pins. It holds each port's image at every other row its booted table carries, which `nxsd` runs when a camera moves to that row. It keeps each port's compiled overlay and a record of each port's verdict at its last activation.

`compose` names its generation current once nothing of its activation can refuse, right before its bring-ups. A compose that refuses before then leaves the running generation current, and the next start of `nxsd` activates that one. A compose that ends on `host: reboot needed` keeps its generation for that reboot, and the generation that runs stays current. The start of `nxsd` after the reboot, or the first `nxs` command where no `nxsd` runs, makes the kept generation current.

A compose that Ctrl-C, a closed pipe, a lost session or a stop of `nxsd` ends once the boot entry is installed keeps its generation. The reboot line comes last, once the generation is on the disk.

Until that reboot every command reads the generation that runs, and a port `nxsd` runs keeps running. `nxs up`, `nxs down`, `nxs <node> set`, `nxs <node> run`, `nxs describe`, `nxs-camera` and `nxs generate` work as before the compose. A row a `set mode=` chose before the reboot ends at it. An exposure hold made before the `compose` ends at its stop, and one made after the stop stays until the next `compose`. An `nxsd` that starts in that boot loads the generation that runs. `nxs describe` lists `host: reboot needed` among its findings.

`nxs compose --rollback` prints `host: reboot needed`, exits 3 and changes nothing, and its `--dry-run` still prints its plan. A second `compose` compares the declaration with the kept generation. One that holds the same prints `generation 8 stands: the declaration did not change`. A `compose` before that reboot stops on it and brings no port up, a plain one after `nxs compose --fdt` too. One that differs records a generation that takes the kept one's place, and the kept one is removed, since it never ran. No `compose` removes the generation that runs before the reboot.

`nxs compose -c <file>` of another file reads no kept generation. Where no `nxsd` runs, it can still bring the ports of its file up before that reboot.

A `compose` that compiles what the current generation holds records no generation and prints `generation 7 stands: the declaration did not change`. The image never reads the booted tree, so the first `compose` on a fresh host and the one after its reboot record one generation. The pointer stays, and a port off its image still comes up on generation 7. Composes of no change therefore push no kept generation out, and the rollback keeps the last change. The tool's build is part of a generation, so the first `compose` after an upgrade records one. The plan of a compose of no change reads `generation 7 would stand: the declaration did not change`.

The generations live under `/var/lib/aliensense/generations` with the shared store (§3.2), else under `~/.local/state/nxs/generations`, and `current` names the one the host runs. An image two generations pin is stored once. The last five generations a compose activated are kept, and the current one is never removed. `nxs describe --generations` lists them, the current one marked, with the date, the declaration's hash and the firmware each pinned. Each port's rows close the line, `cam0 rows A allpixel_2064x1552_raw10; B allpixel_2064x1552_raw10; A+B allpixel_2064x1552_raw10`.

A rollback stays within a release. After an update to 1.4.0 the generations 1.3.0 recorded are still listed, and `nxs compose --rollback` to one is refused before a camera moves: `generation 7 was recorded by an earlier release, and this release does not read it`. Its declaration is the way back to that rig. Put it in place and compose it:

```sh
cp /var/lib/aliensense/generations/7/declaration.yaml /etc/aliensense/suite.yaml
nxs compose
```

The `cp` overwrites `suite.yaml`, so keep a copy of an edit you have not composed. The compose records a new generation of the installed release. That release and its camera driver package stay, and so does the firmware of an NXS Pod whose entry pins none. Before the first compose of 1.4.0, the two commands bring such an NXS Pod to 1.4.0. A generation that a release candidate of 1.4.0 recorded is not refused, and a rollback to it is not covered.

`compose` refuses a personality whose model the installed assets lack, or carry with other bytes, before it records a generation or runs a schedule. The line reads `nodes.<nxs-pod>: <personality> runs the model <name>, which the installed assets do not carry`, and `nxs install` under it. Once it records the generation, it flashes each NXS Pod and pushes each model from the generation's own copy, as a rollback does.

A bad change rolls back: `nxs compose --rollback` activates the previous generation, and `--rollback N` generation N, each one of the same release (§5.11). Its schedules run again. Its flash steps push the generation's own copy of each build, its convergence uploads its images, and its `boot_table` entry installs its overlays. `suite.yaml` stays as it is, and `nxs describe` then names the gap (§5.8).

Nothing rolls back by itself: a failed activation reports and stops. A rollback or a compose to a generation whose stored image does not read, or whose pin a device refuses, changes nothing. It ends 1 on the root's line, and the current generation, the boot entry, the roots and the set holds stay. `nxs compose --rollback --dry-run` prints the generation it would activate, its declaration's hash and each port's graph image, and activates nothing.

A generation the laws refuse now, as after an assets upgrade, is refused before any schedule runs. The line reads `nxs: generation <N>: <finding>`, and `nxs describe --generations` still marks the generation that runs.

After the reboot `nxsd` brings every declared port up on the generation `nxs compose` recorded, at the rows a `set mode=` chose. On JetPack 7.2.1 the first bring-up on a new table builds the capture stack's configuration in host setup, before the camera links. That takes about two minutes, and about four where each NXS Pod takes this release's firmware in the same start. `describe` reads `cam0: nxsd is bringing the port up, started <n> s ago (<step>)` meanwhile. A bench without `nxsd` runs `nxs compose` again after the reboot, which brings the port up through `up`, and `up` builds the configuration on JetPack 7.2.1.

A Click's personality lands by `nxs compose` alone, on an NXS Pod whose link is up at that moment. Run `nxs compose` again once the port is up, in three cases:

* after the reboot that a compose asked for
* after you exchanged an NXS Pod for another one, whose serial §5.3 covers
* where an NXS Pod's link was down during the compose and came up later

Until then `nxs describe` reads `declaration: OUT OF TUNE`. It names an NXS Pod that `runs no click personality`, or one that runs another than the declared as `drift`, with `nxs compose` under each. After an exchange nothing else says so. The NXS Pod's firmware and its camera's personality land by themselves in all three cases. The NXS Pod keeps the Click's personality across power cycles.

**A Click's declared settings can fall back after a power cut.** Its sample rate, its mounting direction and its other parameters then take values that the NXS Pod stored earlier. Its accelerations can come in other axes from then on. Before the power cut `nxs compose` ends well, and `nxs describe` reads `declaration: IN TUNE`. It happens where the NXS Pod already stores the declared Click with other values, in two cases:

* after NXS Pods changed places, or after one took the place of another
* after you put a host's files back from a copy

There `nxs compose` can set the values on the running NXS Pod and leave its store as it is. The sign is a line such as `retune sample_rate 100→250` in its output, where `deploy panel` stands for a stored value. After the power cut `nxs describe` reads `! drift: config` under the NXS Pod. Such a line after a `set` by hand is no sign of it, since the store holds the declared values then.

To store the declared values, change one of them and change it back:

1. Write another value for one of the Click's parameters into `suite.yaml`, such as its `sample_rate`.
2. Run `nxs compose`, whose output reads `deploy panel`.
3. Write the value you want again.
4. Run `nxs compose` once more, whose output reads `deploy panel` too.

`nxs describe cam0` is the verdict. It prints one line per declared link, `cam0/A: framos,imx900 1920x1080 RAW10, up`, with the rate after the mode where the root reads one. `errors <n>` closes the line of a link that counted errors. The command can exit 0 with a link down, so a script reads each link's line, which says `up` when it runs. The diagnosis follows as sections, `cam0: NXS Hub maxim,max96792a` first with its rows `alive yes` and `csi.overflow 0`, then each link and each camera door. No line repeats a delivery check.

The NXS Hub's section says whether its frame-sync generator runs, `fsync 30 fps`, else `fsync off`. It reads `off` in free run and under `sync_source: external`.

A link that reads not locked and that the declaration does not name shows `declared no` in its section. Its own line names `nxs generate`, which reads what rides it, so the link does not read as a cable fault.

After the sections one line names each CSI output the port's graph image states, with its lanes and lane rate. The image is the one a set through `nxsd` handed the port's root, else the root's image in the current generation, at the declared values. A camera mode the root runs at leaves its CSI outputs unchanged. The line reads `cam0: nxs-hub-cam0 csi.csi 2 lanes at 2400 Mbps`, and `--json` carries the output in the node's `csi_outputs` ([Interface Description §10.1](../nxs-host-interface/)). A lanes or rate compose knows none of reads `lanes unknown` or `rate unknown`.

Then one line counts the values the last `compose` settled at the members of the port's root. It names the generation that settled them, `cam0 settled: 162 values of generation 3 (--json lists them)`. `--json` carries each value under `settled`, with its `node`, `port`, `name` and `value`. The line and the key are absent where no generation holds the port's root, and where the root settled nothing.

Behind an NXS Hub `describe` reads an NXS Pod's head on its camera door and no register of the sensor. The link's line carries no probe verdict. `--json` carries the head's last probe in the camera node's `report` as `probe`, for an NXS Pod's head and a bare head alike. `identified` and `consistent` name a head an `id` or a `signature` probe passed, and `answers` a head a `presence` probe passed. `mismatch` names another part on the head and `silent` a head that did not answer. The key is absent where no probe judged the head since its boot or upload.

A bare head's line reads the same, `cam0/B: sony,imx335 2592x1944 RAW10 30.0 fps, up`.

A link's line names the sensor and the mode the root reads, then the link's state. A link that a stopped bring-up or the port itself parked, with no fact, reads `cam0/B: parked (declared framos,imx900)`, the declared part in the clause.

`nxs down` leaves the links' lines at `up`, though no frame comes. Three signs tell such a port. The line has no mode, `cam0/A: framos,imx900, up`. The NXS Hub's block with its `alive` and `video` rows is missing. And `nxs describe cam0 --json` states `"state": "parked"` for the port. `nxs up cam0` brings it back.

A port its last bring-up left parked is a finding, `cam0: its last bring-up stopped, so its links are parked`, with `nxs up cam0` under it and exit 1. Beside `nxsd` the step is `nxs compose`, and the port's own line names the reason. A port `nxs down` parked is none, and beside `nxsd` neither is one that ran and lost its cable. A bring-up with every cable out, as at a boot, is named, and `nxsd` brings that port up by itself once a cable is back. After an update, a port whose bring-up is refused until the next `nxs compose` is one as well.

An NXS Pod's camera door has a section of its own in the diagnosis:

```
cam0: link A camera door @0x33
  state READY
  mode mode6_1920x1080_raw10
```

The section carries two rows. `state` names the door's state, and a `FAULT` there carries its errno and reason. `mode` names the row the door runs by its label.

A head the host runs has the same section through its camera block, titled by the head's address, `link B head @0x<address>`.

Beside an `nxsd` that runs the port, `describe` prints the links, their locks and their counts as `nxsd` last read them. `nxsd` writes a read only where a value moved, so on a quiet link its last write can be a minute old. `describe` takes it while `nxsd` read the port in the last 5 s, and reads no status register of its own. So no error count is lost to its read. With no `nxsd`, or one that stopped reading the port, `describe` reads the port once itself.

While `nxsd` brings a port up, from its first write to the end of its delivery check, the port is the daemon's. `describe` reads the daemon's verdict of the port before any bus. It says `cam0: nxsd is bringing the port up, started 40 s ago (up 8: nxs-hub-cam0 remap)` with `journalctl -u nxsd -b` under it. The parenthesis names the step `nxsd` is at, and the journal logs each step. The time counts from the start of the port's own run. `describe` probes no NXS Hub meanwhile, so an NXS Hub in its reset never reads as one that does not answer.

That line stands for every bring-up in hand, whichever run started it. It is the one line `describe` prints of the port until the bring-up ends. The command can exit 0 meanwhile, so a script waits until each link's line reads `up`.

A bare `nxs describe` can report `OUT OF TUNE` and an NXS Pod that does not answer until then, since the bring-up holds the port's bus.

`nxsd` serves each action but `describe` under one action lock, held for the action's whole run. So two actions on the ports never interleave, and an action sent during another one waits for it to end. `describe` takes no lock, so it reads the port during another command's bring-up.

`up`, `set` and the NXS Hub's programs of a port `nxsd` brings up wait for its run to end. A `set` that changes the port's image, as `set mode=` does, ends that run at its next step instead. The host's `view` asks `nxsd` nothing.

`nxs down cam0` parks the port. The port stays parked for the boot until an `nxs up cam0`, or a `compose` that changes its image.

A head whose probe reads another part refuses its link's configure, `<block>: the head is another part than <personality>`, an NXS Pod's head or a bare one. The refusal is the link's, never the port's. The executor parks the link, and its journal line names the refusal, `gmsl.B: parked, <cause>`. The parked link takes no join. The port's verdict reads `degraded`, and `describe` reads the link `cam0/B: parked (declared framos,imx900)`.

The park holds until a `compose` that changes the port's image, or an operator's `up` or `run`. A `compose` that changes another port alone leaves it.

A head nothing answers ends `nxs compose` 0 beside a link that comes up. `nxs compose --pod NAME` reads the head of the link that NXS Pod rides, and no other. A link that carries its NXS Pod and no camera reads no head, whatever a run recorded of it earlier in the boot.

The port also parks a link whose join fails three times in a row, whatever the step and the errno. The NXS Hub's join row states the 3, and the executor parks the link inside the tick. The link locks, and each join the tick runs fails, so a fourth would fail too. The journal prints the park once, `gmsl.A: parked, its join failed 3 times in a row`. `describe` reads the link with the last join's fact:

```
cam1/A: down (its join failed at step 8 (nxs-pod-cam1-a upload), errno EAGAIN (11)), parked: nxs up cam1
```

Where a head does not answer, the NXS Pod's own report (§4.10) names it. The fact reads `no head answers on its head connector`, with `check the cable and power of the head` under it. For that check, first take out every NXS Hub's supply, shut the host down and take out its supply (§2.3). Afterwards the host's supply goes in first, and every NXS Hub's once the host has started.

Nothing joins that link again until an event, never a timer. The events are the link's lock falling and rising, a `compose` that changes the port's image and an operator's `nxs up cam1`. So are an NXS Hub that answers again after it went silent, and another link's join after its NXS Pod went silent at its alias. So is the link's own NXS Pod that misses two reads in a row and then answers, and the link joins 5 s later.

One missed read of the NXS Pod starts no join. Its answer buys one round of three joins. Where the round fails too, the link stays parked when its NXS Pod answers again, until one of the other events above.

`nxsd` watches the lock at each look that reads the NXS Hub, also while it waits to bring the port up again. The port's Context holds the park across a bring-up on the same image, which skips the link's steps and keeps it down. An `nxs up` or a `compose` that changes the port's image ends the park, and its bring-up runs the link's steps.

The construction once the NXS Hub answers again runs them too, which maps the link's aliases. Every other bring-up `nxsd` starts on its own skips them. A port whose other links are all down waits for one of them to lock.

While link B fails on its head, link A streams on. The port's reset waits while another resource is up, and B's own join works B alone. The journal says `reset waits while another resource is up` at debug level.

`nxsd` runs an operator's `nxs up` itself. Until it ends `nxs describe` reads `nxsd is bringing the port up`, and `nxs generate` waits for it, 20 s at most. After `run reset` `nxsd` brings the port up again, since the reset takes every link down.

A link that `nxsd` could not bring up reads `down` with the step it stopped at, then `parked` and the command that brings it up. Under the links `describe` then repeats the refusal the daemon recorded since this boot, with its age and a next command. On a frame-synced pair it reads `cam0: the last bring-up by nxsd stopped 240 s ago: 30 fps asked, 30.1 delivered on A (40 of 60 frames), 29.6 on B`, then `  - nxs compose`. An `nxs up` run with `nxsd` stopped is no bring-up of the daemon's, and its next start records none.

Another command may hold the ports, as `nxsd` does for as long as it runs. `describe` reads them through `nxsd` with no lock, so it never waits for a bring-up. Without `nxsd`, a second command that holds the ports is refused with the holder's line, `the roots are held by <holder> (pid <n>): wait for it to end`.

A command that names an NXS Pod silent at its alias is refused with `cam0/A: no NXS Pod answers at 0x32 on <bus>`, with `nxs describe cam0` under it. Where the port is not up the line ends `, and the port is not up`, with `nxs compose` under it.

On a port with two camera links the graph image stages the pair's gain as a value connection. It runs `gain → gain_in` from the leader's camera to the follower's. The executor copies that value, and `nxs describe --graph` draws it as a dotted blue line.

The delivery check inside `up`, `compose` and `set` measures each link's rate through the capture stack. It reads the link's first frames, two seconds of them at most, and compares the rate they came at with the declared one. The bring-up's check says `cam0: verified 30.0 fps (A 30.0, B 30.0)` once, or one line for each link that falls short. `up`, `compose` and a `set` that brings the port up print it, with `nxsd` and without it. `up` and `compose` print it before `cam0: up, generation <N>`.

The verified line gives the rate of the frames that came, and not their number. A longer count shows that a camera goes on delivering. On a host with ROS 2, count the link's `camera_info`, which its camera node publishes with every frame (§5.10). Ctrl+C ends the count:

```sh
ros2 topic hz /nxs/cam0/A/camera_info
```

```
…
average rate: 29.988
	min: 0.031s max: 0.035s std dev: 0.00088s window: 31
average rate: 29.980
	min: 0.031s max: 0.035s std dev: 0.00069s window: 62
…
```

While the camera delivers, two new lines come each second and `window` grows. Once its frames stop, no new line comes. A count on `image_raw` can read lower than the camera's rate, since a raw stream's delivered rate is the middleware's.

Without ROS 2, run 300 frames of the link through `nxssrc` (§4.11):

```sh
gst-launch-1.0 nxssrc port=cam0 link=A num-buffers=300 ! fakesink
```

```
…
Execution ended after 0:00:10.036494379
```

At 30 fps the pipeline ends by itself after about 10 s. Where `nxsd` serves the link and no frame comes for 2 s, the pipeline says `cam0/A: the link's owner serves no frame now: waiting`. A pipeline that opened the link itself ends with an error after 6 s without a frame. `nxs up cam0` brings the port up again.

A window on link A's frames comes from the `nxssrc` pipeline of §4.11, `gst-launch-1.0 nxssrc port=cam0 link=A ! videoconvert ! autovideosink`. Frames to disk come from ROS 2's `image_saver` and `ros2 bag record` on the camera node's topics (§5.10).

On a SiMa Modalix the count and the camera nodes take every link of a port through `libnxs-modalix.so`, each on its own virtual channel. A colour link's frames are `rgb8` from the ISP under SiMa's own 3A, a monochrome link's `mono8`. A colour link's picture uses SiMa's generic tuning tables, since no sensor is tuned.

A bare `nxs describe` judges the whole declaration against the NXS Hub directories and the installed personalities:

* modes must exist for the declared sensor and be one its personality's program carries
* fps must sit within the mode's range on the port
* the sync source must be one the chain offers
* lane counts must carry the mode's rate and, for a pair, both heads' lines together
* every NXS Pod parameter must be one of its personality's declared values

Each finding prints under the node it names and the command exits nonzero.

`nxs describe <camera>` prints the camera's type, and `nxs describe <port>/<link>` prints the same. Its connectors, ports and pins come first, then the parameters `set` takes, each with what it admits, then the programs. The `mode` parameter names the modes, `parameter mode: mode7_1032x776_raw10, mode6_1920x1080_raw10, …, default mode7_1032x776_raw10 (run)`.

A `set` of `mode` refuses a mode the port's table boots no row for, as below.

On a Jetson host the capture stack takes its modes from the booted device tree. `compose` keeps the tree in step with the declaration. The tree may lack a declared link's mode, a link's capture channel, an NXS Pod's node at its camera door, or the lane count. It may also state another lane rate than the port settles, as after a change of `csi_rate`. Then it generates the port's overlay from the NXS Hub directory and the installed cam personalities. It installs the overlay under the `aliensense_gen` boot label as the default and stops with `cam0: reboot needed`.

An NXS Pod's capture node sits at its link's camera door, `0x33` on link A and `0x35` on link B. It binds the map's driver from the kernel package on the host that owns the NXS Hub. A host whose boot table places the node elsewhere reboots once more. Its first `nxs compose` stages the port's table as its root step, prints `cam0: <files> hold another boot table than the generation's` and `cam0: reboot needed`, and exits 3. A kernel package without the map's driver stops the run before that, with `no camera kernel package for <kernel>` and `nxs host run install` under it.

On a Jetson a head with no NXS Pod keeps the universal driver and the host's register path. On a SiMa Modalix it takes the door driver's passive node, which offers its exposure, gain and line as controls.

Behind an NXS Hub its node sits at its link's head alias, `0x1E` on link A and `0x1B` on link B. A camera node that pins `host_address` sits there instead. The serializer maps that address to the head. On a connector it sits at the head's own address. An NXS Camera's node binds the map's driver at `0x31` on its connector, and at its link's camera alias behind an NXS Hub.

On a passive host each camera channel's node binds the map's driver marked `aliensense,passive`. It carries the mode table the camera door would serve as `aliensense,modes`, compiled from the link's personality, and no register widths or control table. The driver takes its formats from the tree and transfers nothing on the NXS Hub's bus, which the NXS Hub's owner masters. `nxs compose` compiles a passive port's own schedule, the host's entries with no step of the NXS Hub or an NXS Pod. It records the schedule in the generation and runs it, and leaves the port's bring-up to that owner.

Every stream of such a port takes this node, an NXS Pod's at its camera door's address. Each link's capture record says `passive=1` and names no head image. No frame library writes the camera there. A SiMa Modalix session opens no exposure loop, and a Jetson's Argus session locks its exposure and gain. The frames carry `exposure_ns` 0 and `gain` 1.0, since the host does not know the values the owner set.

A declaration the booted table fits may have an installed file that differs, as one put back after the reboot it asked for. `compose` then stages the file as its root step, `cam0: <file> holds another boot table than the generation's`, and ends on `cam0: reboot needed`. A staged step whose `sudo` command runs by hand after a reboot lands the file in that boot. `compose` and `describe` then read it as waiting for the next boot. On a Modalix that holds for `dtbos` whichever of U-Boot's two environment copies `fw_setenv` wrote. A host whose clock starts behind after the reboot can still read a hand run made before its network time sync as taken.

The rows follow the declaration's bit depth too, since the table carries the one bit depth the declared modes run. So a declared mode of another bit depth installs the overlay again and asks for a reboot. A row's default rate is 30 fps whatever rate the declaration names. A change of the declared rate therefore installs nothing, and the port takes it at run time.

The label carries the overlays of the declared ports alone. A port may leave the declaration, as when an NXS Hub moves from cam0 to cam1. Then `compose` drops that port's overlays from the label with one line per file. The line reads `cam1: dropped <file> from aliensense_gen: port cam0 is not declared`, and the run stops with `cam1: reboot needed`.

A mode of another pixel format than the table's, asked by a `set` of `mode` without declaring it, is refused before any write. The refusal reads `cam0/A: 2064x1552 RAW12 boots on no row of this port's table (the table carries one pixel format, RAW10, chosen by the declaration)`. It names the declaration that carries the mode and the modes the table carries. One overlay per port carries both virtual channels, so a second camera on a port needs no further overlay.

The boot launcher applies overlays only under an `FDT` line, so the generated label names the Jetson module's base DTB. That is the `kernel_*.dtb` under `/boot/dtb`, and where several are there, the one whose first root `compatible` equals the booted tree's. Without one, as on a JetPack 7.2.1 image, it is the vendor DTB in `/boot` that declares it. The install refuses rather than guesses when no file or several files qualify, and `nxs compose --fdt <dtb>` names the file by hand.

The launcher applies the label's overlays as a whole and boots none of them when one file is missing. So the label names only files on disk. The install drops an entry for a missing file and prints `dropped <path> from aliensense_gen: no such file …`.

`nxs describe host` prints the host page: `host: <type> (<model>), <stack>-<release>`, then the boot label and its overlays. On a host that captures cameras it says whether the `ros2` and `gstreamer` nodes are installed, `ros2: installed for jazzy` or `ros2: not installed`. It names the three libraries the tool runs, `libnxs`, `libnxs-pod` and `libnxs-camera`, each at its path or `not installed`. Once a generation holds the host node, that node's type follows under the page: its connectors, ports, pins, parameters and programs. The tool takes `libnxs-camera` at `NXS_LIBNXS_CAMERA` where the variable names it, else beside `libnxs`, as it takes `libnxs-pod` at `NXS_LIBNXS_POD`. A camera node of `nxsd` links the `libnxs-camera` beside `libnxs` and loads no runner library.

A host where one of the three libraries is missing or does not load runs no device. `up`, `down`, `set`, `run`, `generate`, `compose` and `describe` of a node, a port or the rig then print that fact alone and exit 1. `nxs describe host` still runs, and names the library it does not find.

On JetPack 7.2.1 the capture stack also opens no session without a tuning built for the booted table. The port's host setup builds it before the camera links come up, one short capture session per mode. The capture daemon stops for the build and starts after it. A mode's daemon that does not end in 8 s of its stop is killed, and one that outlives the kill refuses the build. The tuning lands under the port's badge in `/var/nvidia/nvcam/settings`, with a record of the table, the release and the overrides it was built for. Setup builds none while that record names the port's own, and the build ends `cam0: tuning <file> built for <n> modes`.

The build folds in the vendor's ISP override for each sensor the Jetson host package names one for, fetched once into the state store. The package's `sensors.yaml` names it by the model the camera's description names, such as `imx900`: the file's URL and digest. An offline host copies the file where the refusal names it, then runs `compose` again. A changed override moves the record, so the port's next host setup builds the tuning again.

On JetPack 7.2.1 the build needs NVIDIA's camera hotfix (§3.2). Where a file of it is absent, `up` and `compose` name the file and the step. The build's stop of the capture daemon ends any session open on the host's other port. At boot `nxsd` brings every declared port up, and each host setup builds what its table lacks before the links.

The object lets the capture stack open the booted table. It is not a characterised tuning of the sensor, so colour and noise follow the stack's default tuning.

`nxs up cam0` and `nxs down cam0` are the manual per-port form of what `nxsd` does at boot. `up` runs the graph image the port was handed last, and refuses with `nxs compose` under it where no generation is current. The executor in the host library runs it and brings the NXS Pod to the declaration too. It refuses a link whose head does not answer as the declared sensor. Behind an NXS Hub it reads no identity of an NXS Pod's head, since the NXS Pod runs the declared build. It builds the capture stack's configuration the booted table lacks once the heads stream, and its bring-up ends on the delivery check.

`up` prints the bring-up's lines, the delivery check's line among them, then `cam0: up, generation <N>`.

`down` runs the park of the port's graph image. Behind an NXS Hub the park turns the trigger off and gates the capture output off. It then runs each head's `park` entry. The host writes nothing at an NXS Pod's head, and each NXS Pod runs its personality's `park` entry, `NXS Pod B: park (imx900)`. The host runs a bare head's `park` entry from the same personality, on a connector port too. A head that does not park prints one line, such as `NXS Pod B: park (imx900): failed, going on`, and the port still parks.

Under `nxsd`, `down` answers once the port's consumers have ended, and names one still running past its stop grace with exit status 1, `cam0: parked, ros2-cam0-B still runs past the stop grace`.

An `up` whose schedule stops under way parks what it started, before it ends on the step's line with `nxs describe cam0` under it. An NXS Pod run still live is aborted (`NXS Pod A: its live run aborted`). For the whole port the `park` schedule stands every head by (`parked after the stopped bring-up`). The links stay unknown, so the next `up` and `nxsd` bring them up again.

While the port waits so, `nxsd` reads its NXS Hub twice a second and logs only what moves. The journal reads `nxs-hub-cam0: does not answer` when the NXS Hub stops answering, and `nxs-hub-cam0: answers` when it answers again. A read that finds the port as the last one did logs nothing.

**The daemon.** `nxsd` runs the ports between your commands. It starts at boot and runs the current generation, the one the last `nxs compose` of `/etc/aliensense/suite.yaml` recorded. You see its work in `journalctl -u nxsd` and in `nxs describe <port>`, and you steer it with `nxs compose`, `nxs up` and `nxs down`.

Before your first `nxs compose` the daemon logs `nxsd: no generation is current: nxs compose records one`. It serves the `compose` you run over its socket and then runs that generation. A generation recorded by a release before 1.3.0 opens no port, and the journal logs the refusal as `nxsd: <refusal>`. It then holds no port until you compose.

`nxs compose -c <file>` brings the ports up itself from the file it names and records no generation, so the daemon does not run that file at boot. Beside a running `nxsd` it is refused with `the roots are held by nxsd (pid 812): wait for it to end`, exit 2. Two ways past it stand under the line. Stop the daemon with `sudo systemctl stop nxsd` and run the command again, or put the file at `/etc/aliensense/suite.yaml` and run `nxs compose`.

**A compose.** `nxs compose` records the generation, then hands `nxsd` its number over the daemon's socket. The unit has no reload command, so `systemctl reload nxsd` is refused. The daemon then brings up each port whose graph image changed, and each port whose last bring-up stopped for a reboot.

The journal names each step of a bring-up as it runs, `up 8: nxs-hub-cam0 remap`. It names each resource the executor takes down or brings up, `gmsl.A: down, not ready` and `gmsl.A: up`.

The daemon judges the generation's declaration as `compose` judges it. A finding of the laws holds the daemon until the next `compose`. A declared mode the booted table lacks, or another lane count, is no finding. The port's `boot_table` entry writes the table, and the bring-up ends on `cam0: reboot needed`. After the reboot the same generation finds the table in place.

**Verdicts and retries.** At start the daemon opens each port and steps it on a thread of its own. Its step brings up a port not up on its image in this boot. So a port that does not come up holds no other back. A port's camera nodes start once its own bring-up ends. Each bring-up ends on a verdict: `up`, `degraded`, `refused` or `reboot needed`.

A refused port waits for an event, and no timer brings it up again. Twice a second the daemon reads the block the refusal names and the NXS Hub's lock bits, one transfer each. A block that answers again after a silence brings the port up again in that step. So does a lock that reads clear and then set, or a pass with every block answering after a refusal that names none. A bring-up that fails the same way then waits for the next such change. The journal says a line only where a block moves, as `nxs-hub-cam0: does not answer` and later `nxs-hub-cam0: answers`.

A refusal at the host's own step, its `setup` or its `up`, waits for the host to serve. Twice a second the daemon asks the host, with no transfer. A Jetson serves once nvargus-daemon has run for 3 s. An answer of no and then one of yes brings the port up again. On a Jetson, `setup` and `up` also wait up to 15 s for nvargus-daemon before they touch it. So a boot that starts the service beside the daemon ends inside one bring-up.

A verdict holds for the boot it was recorded in. `nxs compose` brings a refused port up again, with a new image or the one it has. The daemon's start, as after `nxs install`, brings a port refused at the host's own step up once more. A bring-up that stops at `cam0: reboot needed` waits for the reboot.

**Your commands and the retries.** A port you park with `nxs down cam0` stays parked until `nxs up cam0`, or a compose that changes its image. `nxs up cam0` runs its own bring-up whatever the port's verdict. Where the host's own step refuses, `nxs up` prints the host's finding above the line the bring-up stopped on. The journal holds the same finding.

Your command's bring-up of a port runs as the daemon's own does. `nxsd` first ends every process it runs on the port's links, so each camera node closes its session before the NXS Hub's setup. That holds for `nxs up cam0`, an `nxs compose` that brings the port up and a counted `set`. The journal reads `cam0/ros2-cam0-A: no longer wanted: ending it` and the node's end, `cam0/ros2-cam0-A: exited (rc 0)`, before `up 0: host setup`. Its `started` line follows the last step. A consumer attached to a link's owner rides through it (Several programs on one link).

`nxs describe cam0` prints the verdict the daemon recorded, `cam0: the last bring-up by nxsd stopped 4 s ago: <refusal>`. Its next commands follow under it.

**A running port.** At each pass of the tick, every half second, the daemon reads the blocks of each up link. A link whose own block reads silent on 16 passes in a row, 8 s, has its join due. That block is its NXS Pod or an NXS Camera. The other link streams on through the join and loses a few frames. On a Jetson its picture can also stand still for some seconds, while NVIDIA's capture daemon waits for the lost link's last frames.

A camera node that ends twice before it counts a frame is not started again. The journal names the node by its row, `cam0/ros2-cam0-A: ended 2 times before it counted a frame: it waits for its resource or a need to rise`. The node starts again once its link comes up again or a need for it rises.

An NXS Hub that stops answering, as in a power cycle, makes its port's bring-up due once it reads silent for 1 s. The daemon brings the port up again once the NXS Hub answers, with no command of yours. The journal logs each step of that bring-up.

A port whose links all go down while the NXS Hub answers, as in a supply dip, comes back the same way. The journal reads `gmsl.A: down, not ready` for each link, and the port comes back once a link locks. On an NXS Hub whose links share one supply, plugging a camera cable in also resets the other link's NXS Pod (§2.3). Every link of the port then goes down and comes back the same way.

**A camera that changes its mode.** Twice a second the daemon reads the state and the mode of each up camera door. A camera that runs another row of its personality, as after a driver's MODE commit, has its link brought up at that row. The bring-up runs the image the generation holds of the port at that row, and the daemon composes nothing. The port's camera nodes stop for the bring-up, and the other ports' nodes run on.

A camera that restarts goes back to its default row, which nobody chose, so the daemon does not follow it. A camera behind an NXS Pod then reads `not configured` in `nxs describe`, and the daemon joins its link again, which configures it. It does so with a camera node on the link or none, and at its own start for a camera that restarted before. Three joins in a row that fail park the link. On a port with one camera link the join is the port's whole bring-up, and one that fails leaves the port refused until `nxs up <port>`.

A camera that keeps restarting has its link joined for its restarts three times in ten minutes at most. The third such join says `cam0/A: joined 3 times in 10 min for a device that restarted, so the next join waits for the end of that time`, with `nxs up cam0` under it. On a Modalix each join also ends the programs of the port's other link and starts them again. Its frames stop for that time. A camera node that misses its frames asks for a join of its own, and those are not counted.

A join brings the NXS Pod to its declared firmware first, as a bring-up does. A build pushed by hand with `run firmware` therefore stays until the port's next bring-up or a join of that link. The push says so under its result, and the `firmware` pin keeps another version (§5.4).

An NXS Camera reads its default row after a restart, with the declared one behind it where that is another. A camera node that misses its frames has the link joined again. With no node on the link, `nxs up <port>` configures it, and so does a `set mode=` of the row the port runs.

A driver's commit of the default row of an NXS Camera reads the same as a restart. Where the port runs another row, its next bring-up puts that row back. `nxs <camera> set mode=` keeps the default row.

The journal logs each step of that bring-up. `nxs compose` compiles that image for each row the port's booted table carries beside the declared one. One image moves a single camera link to the row, and the other links keep their declared rows. On a pair one more image moves both links to a row each of them carries.

A pair whose links move to two different rows, neither of them declared, has no image. A row the booted table does not carry is refused, and the refusal is the port's verdict. A lawful row the generation holds no image of is refused too, `cam0: generation 4 holds no image of cam0 at cam0-A mode=7, cam0-B mode=6`, with `nxs compose` under it. After a refusal the port goes back to its recorded rows.

**Stopping the daemon.** `sudo systemctl stop nxsd` signals every camera node and the NXS Pod bridge to end at once, and ends the schedule in hand at its next step. A process left 8.192 s after the signal is killed, so a stop outside a schedule ends every node inside 8.2 s. The journal says so in one line, `<port>/<row>: ignored SIGTERM for 8192 ms: killed (pid <n>)`. A node or the bridge that printed no line yet ends on one line.

The 8.192 s cover the longest close of a node. Its stream-off commit can wait 4552 ms at most behind one commit at each of the port's two camera doors. It then runs its own 556 ms. systemd gives the stop 180 s, since a flash or a model push is one step of tens of seconds.

The daemon waits for every process it started before it exits. A camera node stopped inside its start has the NXS Hub's output gate opened again first. So a pipeline you start right after the stop opens its session.

**What else the daemon keeps.** A bring-up's delivery check never restarts `nvargus-daemon`. A check that falls short refuses the port at the host's own step, which waits for the host to serve. The daemon keeps a synced pair at one gain, on a host and on an NXS Module alike. A bench without `nxsd` declares the NXS Hub's `gain` instead. Its sample bridges keep the clocks of the NXS Pods they serve (§5.7).

Behind an NXS Hub an NXS Pod runs the sensor's personality for the head it carries. The host runs a head with no NXS Pod at the head's address, by the same steps, on the port's own bus too. An NXS Camera runs no personality from the host, which commits its camera door instead (§5.1).

An NXS Hub link whose NXS Pod carries no camera, as in the unboxing kit, comes up as the link alone. The NXS Pod answers at its alias and holds its click personality. No camera program, boot table or tuning is composed for it. `describe` reads the link by its state alone, `cam0/A: up`, since no camera rides it.

An NXS Pod only link beside a camera link on one NXS Hub is refused as one port. The NXS Hub brings two links up together only as a pair, and a pair is two camera programs. So the NXS Pod's `head` takes a camera node, or the link comes up alone.

Live adjustments (`nxs camera-cam0-a set fps=25`) commit an NXS Pod's camera door or write a bare head's registers under the same laws, and never touch the declaration. A parameter the camera does not have goes to the link's NXS Pod, with no link isolated. `nxs describe` shows a mode that a `set` changed, and no rate. `nxs generate --freeze` does not adopt them, so write them into the declaration by hand (§5.5).

On a Jetson a new `mode` in the declaration can change the port's boot table. Where the port runs that mode already, set live, `nxs compose` beside `nxsd` ends with 0 and installs no table. The port's cameras are then down after the next reboot. So once the declaration names the new mode, stop `nxsd` and park the ports first. The compose then ends on `cam0: reboot needed`, exit 3, and one reboot is enough:

```sh
sudo systemctl stop nxsd
nxs down
nxs compose
sudo reboot
```

For the same rig on another robot, install the tool, run `nxs install` and copy `suite.yaml`. Then run `nxs compose` until it exits 0, rebooting each time it prints `host: reboot needed` or `<port>: reboot needed`. A stock image reboots once for the camera buses and, with a camera declared, once more for the port's table. `generate` is for hardware you do not know. Reproducibility is the wheel version plus the assets version plus the declaration. `compose` refuses assets of another release.

#### A link down

Handle a coax, a flat cable or a camera head only without power. Take out every NXS Hub's supply, shut the host down and take out its supply (§2.3). Afterwards the host's supply goes in first, and every NXS Hub's once the host has started. What follows describes a cable that fails or comes loose.

A port comes up with the links that lock. A link whose serializer does not lock is marked down, and the port comes up without it. `up`, `compose` and `nxsd` print one line for the link and end 0. The line names the failed step's fact, a bare errno in words. `up` and `compose` follow it with the check of the link's cable and head:

```
cam1/A: nothing answers on link A (no lock at 6 or 12 Gbps): the port comes up without it
  - check the coax and the head's power on link A
```

The port's verdict is `degraded`. The other link streams and publishes its topics, and its NXS Pod's samples go on. A link whose head does not answer is down for its camera alone, and its NXS Pod's Click publishes on with its clock disciplined. The schedules skip the down link's steps, and the NXS Hub program's per-link entries run for the live link alone. The delivery check at the bring-up's end counts the links that came up alone.

A declared frame sync stays on: the generator pulses, and the live link takes the trigger alone. The gain copy waits for both links.

A port that comes up with one link runs that link alone in the NXS Hub's single-link mode, which runs that link's PHY alone. An NXS Pod plugged into the other link later joins at the port's next bring-up, as `nxs up cam1`, which builds both links. A link lost from a port that came up with both joins by itself, as below.

`nxs up cam1/A` brings link A alone up on a port that runs. It runs link A's join where the link is down or parked, and link B streams on. A link the single-link mode runs off finds no lock in that join, and `nxs up cam1` takes it. On a port that is not up, `nxs up cam1/A` brings the whole port up.

`nxs describe cam1` names the down link from the port's Context ([Interface Description §6.15](../nxs-host-interface/)). The command can exit 0 while a link is down, so read the link's line:

```
cam1/A: down (the link went down), joining when the link locks
```

The tick joins the link by itself once its lock rises. A port with no link up can miss that rise, and `nxs up cam1` then brings its links up. `--json` carries the link's `state` and `refusal` under the port's `resources`, on `nxs describe cam1` and on the bare `nxs describe`.

The executor in `libnxs` runs each port's events, and `nxsd` calls the executor's tick every half second. Each tick reads every block's values, and a link whose lock goes is down at once. The NXS Hub's `recover` then runs for that link alone. It puts the link to listen at the serializer's defaults, and runs once more if the link stays down for 60 s. When the link locks again a tick joins it alone, 5 s after the lock bit rises. A join that fails takes the link down again, and the next rise of its lock bit joins it again.

On a Jetson the live link streams on while the link joins. A cable plugged back resets the other link's NXS Pod through the NXS Hub's supply, so the port is constructed again on both links.

A link that falls twice inside 60 s, a join that fails among the falls, makes the NXS Hub's `reset` due. So does a required link whose video does not lock, which refuses the bring-up. The reset holds the whole port, so `nxsd` runs it once, then brings the port up again. The camera node's `/diagnostics` counts the link's recoveries as `recoveries`.

The NXS Hub's `recover` program is a link's recovery, which `nxsd` runs when the link's lock falls. `nxs nxs-hub-cam1 run recover A` runs it by hand on link A, and `nxs cam1 run recover` on every link. `nxs describe nxs-hub-cam1` lists the programs the port's graph image offers.

A port of two links of one kind may lose one after it came up with both. On a Jetson the NXS Hub then feeds the down link's pipe from the live link's stream. `nxsd` ends the down link's camera node, `cam0/ros2-cam0-B: no longer wanted: ending it` in the journal, and starts it again once the link has joined. That holds on every host. The live link and the host's other streams run on, and each can lose a few frames at the loss. The join points the pipe back at the link's own stream.

On a Modalix a loss of link B, the link on the receiver's first channel, also stops link A's stream. Link A's node then starts again. Where that start holds, link A publishes again within 20 s of the loss. Where it fails twice, link A stays dark until link B's cable is back or `nxs up cam0` runs. At a loss of link A, `nxsd` ends link A's node and leaves link B's running.

The join runs the link's NXS Hub entries, its NXS Pod and its camera. On a frame-synced port it ends on the camera's fast trigger and its video lock. The journal reads:

```
gmsl.A: down, not ready
gmsl.A: up
```

`nxsd` then starts the link's camera node, or the node it kept publishes again, and the tick copies the pair's gain again. A join keeps the pair's parts. On a Jetson the live link's stream runs on unchanged. On a Modalix a join beside a live link starts both nodes again together behind one closing of the gate. The leader is the first synced link up when the port's sync is recorded, at its bring-up or a `set` of `sync_source`. While it is down the follower keeps its last gain.

A cable pulled while the port runs takes its link down the same way. Within a second `describe` names the link down. On a Jetson the other links stream on, and each can lose a few frames at the pull. On a Modalix link A publishes again within 20 s of a loss of link B where its restart holds.

A cable plugged back resets the other link's NXS Pod through the NXS Hub's supply, with or without `nxsd` running. Every link of the port goes down, and `nxsd` constructs the port again. Both links publish within 60 s of the plug. A plug that lands during a construction of the port waits for that construction to end first.

A camera node pins its link as required with `required: true`, a pin as `serial` is:

```yaml
  camera-cam1-a:
    type: 'framos,imx900'
    parameters: {mode: mode6_1920x1080_raw10, required: true}
```

A required link that does not lock refuses the port's bring-up. `up` and `compose` end 1 on the line without its tail, `cam1/A: nothing answers on link A (no lock at 6 or 12 Gbps)`. `nxsd` records the verdict `refused`, and the port waits for the link's lock to rise. Pin a link required where the robot must not run without it.

The part on a camera's head, `color` or `mono`, is the part its camera door serves. One IMX900 personality serves both parts and declares the colour one. The NXS Pod reads the head's part at boot and in the personality's first configure, and serves it at its camera door. Each `nxs up` and each join records it, and `nxs describe <camera>` lists `part` as a read-only parameter the device serves. The camera node's pin `chromacity` states the part for a head whose door serves none. `nxs generate` writes the pin from what each door serves:

```yaml
  camera-cam0-a:
    type: 'framos,imx900'
    parameters: {mode: mode6_1920x1080_raw10, chromacity: mono}
```

On a Jetson a monochrome camera's node publishes `mono8` with no pin declared. On a SiMa Modalix its camera door streams `Y10`, which the port overlay marks at boot from the declaration (Cam Personality Reference §3.1). There the node publishes the declared part, and `nxs up` says a head that serves another one, with the pin and `nxs compose` as the next command. Another value of the pin is refused with the two it takes. A door that serves `part unknown`, an NXS Pod on an earlier firmware or a silent head, leaves the part to the pin, else the personality's.

### 5.12 A rig an NXS Module owns

An NXS Module whose `mezz` connector joins an NXS Hub's `mezz` connector owns the NXS Hub and runs its schedules itself (host interface §6.13). A declaration with no host node describes that rig. It names no machine that composes it:

```yaml
nxs: "1.4"
nodes:
  n6: {type: nxs-module}
  nxs-hub-cam0: {type: 'maxim,max96792a'}
  nxs-pod-cam0-a:
    type: nxs-pod
    parameters: {alias: 0x32, door: 0x33}
  ser-cam0-a: {type: 'maxim,max96793'}
  camera-cam0-a:
    type: 'framos,imx900'
    parameters: {mode: mode6_1920x1080_raw10}
connections:
  n6.mezz: [nxs-hub-cam0.mezz]
  nxs-pod-cam0-a.ser: [ser-cam0-a.csi]
  ser-cam0-a.gmsl: [nxs-hub-cam0.gmsl.A]
  camera-cam0-a.csi: [nxs-pod-cam0-a.head]
```

Name the connection to the NXS Module on the command line, here its USB serial port, and read the plan first:

```sh
nxs -t cyphal-serial -p /dev/ttyACM0 compose --dry-run
```

```
generation 1 would be recorded
nxs-hub-cam0: graph image 3905 B, sha256 c76a35481ab838f2
```

The plan reads no device. Then run `nxs compose`:

```sh
nxs -t cyphal-serial -p /dev/ttyACM0 compose
```

`compose` records the generation in this machine's store as it records a host's, and a file `-c` names records none (host interface §9, `compose`). The NXS Module itself keeps the images its store holds. `compose` writes no personality, parameter or model to the NXS Module, and the 1.4 tool updates no NXS Module's firmware.

It puts each image the graph names into the NXS Module's store in the order of their names, then the graph image. Those are the NXS Hub's program, link A's serializer image and camera A's personality. The NXS Module picks each socket by the image's kind: the graph image takes the `SCHEDULE` socket, and the others take the IMAGE sockets. The tool finds each socket by the image's CRC-32, and an image a socket holds already is not sent again. Each image sent prints one line, here into an empty store:

```
nxs-hub-cam0: Max96792a uploaded to n6's IMAGE_0 socket
nxs-hub-cam0: Max96793 uploaded to n6's IMAGE_1 socket
nxs-hub-cam0: imx900 uploaded to n6's IMAGE_2 socket
nxs-hub-cam0: graph image <n> B uploaded to n6's SCHEDULE socket
```

Then it runs the graph image's socket with `ACTIVATE` and reads `VM_STATE` every 0.5 s until it leaves `RUNNING`, for 120 s at most. The NXS Module's log lines print indented under the port, and `VM_ERROR` is the verdict. A schedule that ends `0` ends the run on `nxs-hub-cam0: up on n6`, exit 0. A schedule that refuses ends on its errno and the connection's `describe` command, exit 1:

```
nxs-hub-cam0: the schedule on n6 refused: ENOLINK (67)
  - nxs -t cyphal-serial -p /dev/ttyACM0 describe
```

The map carries no log, so where the connection carried no log line the refusal also names the Cyphal subject of the NXS Module's log. A second `compose` finds the graph image the store holds, its last run ended `0`. It sends nothing and prints `nxs-hub-cam0: n6 runs this graph image, left as it runs`, exit 0.

A connection nothing answers on ends on `n6: no answer on serial /dev/ttyACM0`, exit 1. Over I²C a device that answers as an NXS Pod takes no image, and the `nodes.n6` line names its kind, exit 1. A `compose` that names no connection refuses the port, exit 2:

```
nxs-hub-cam0: its owner n6 runs on another machine
  - nodes.n6.type
```

One connection reaches one NXS Module, so a rig two NXS Modules own refuses each port the same way. `nxs -t cyphal-serial -p /dev/ttyACM0 compose --rollback` activates the generation before the current one in this machine's store and puts its images into the NXS Module the same way.

### 5.13 Cyphal devices

A Cyphal device on the host's CAN bus or on a Cyphal/serial link is a node of the declaration. It is an ESC, an NXS Pod with no GMSL link or any UDRAL device. Its description comes from the device itself, read from its registers, and no file ships for it. The host offers each SocketCAN interface as a `can<N>` port, and `nxs describe <host>` lists the interfaces it has.

`nxs generate` listens on every SocketCAN interface that is up, and on each serial port the declaration connects. A heartbeat names each node on the link. The tool reads the node's `GetInfo` and every register through `uavcan.register.List` and `uavcan.register.Access`. It keeps the reading in the state store under the node's unique ID, so the declaration check and a dry run need no bus. A node whose `GetInfo` names an NXS Pod, `com.aliensense.nxs`, stays an NXS Pod node. The report names each device:

```
device com.example.esc on can can0 node 10 serial e0e1e2e3e4e5e6e7e8e9eaebecedeeef fw 2.7
```

The seed declares one node per device, named for its product, its link and its node-ID. Its type is the name its `GetInfo` serves. It pins `node_id` and `serial`, the 32 hex digits of the unique ID. Each mutable persistent register that fits a row is a parameter, in display form. Against a kept declaration, `generate` names each device the declaration does not have, with `nxs describe <type>`. This ESC answers at node-ID 10 on `can0`:

```yaml
nxs: "1.4"
nodes:
  host: {type: jetson}
  esc-can0-10:
    type: com.example.esc
    parameters:
      node_id: 10
      serial: e0e1e2e3e4e5e6e7e8e9eaebecedeeef
      motor.pole_count: 14
      motor.reversed: 'false'
      motor.current_max: 12.5
      uavcan.pub.feedback.id: 1200
      uavcan.sub.setpoint.id: 1100
connections:
  host.can0: [esc-can0-10.can]
```

`nxs describe com.example.esc` prints the description the registers gave:

```
com.example.esc: esc
  port can: cyphal-can bus
  port setpoint: cyphal-can input
  pin node_id
  pin serial
  parameter motor.pole_count: 2..64, default 14 (apply)
  parameter motor.reversed: false, true, default false (apply)
  parameter motor.current_max: -2147483.648..2147483.647, default 12.5 (apply)
  parameter uavcan.pub.feedback.id: 0..65535, default 1200 (apply)
  parameter uavcan.sub.setpoint.id: 0..65535, default 1100 (apply)
  output feedback: reg.udral.service.actuator.common.Feedback.0.1
  readout uavcan.node.description: motor 2 (read-only)
  readout uavcan.can.bitrate: 1000000, 4000000 (read-only)
  readout uavcan.pub.feedback.type: reg.udral.service.actuator.common.Feedback.0.1 (read-only)
  readout uavcan.sub.setpoint.type: reg.udral.service.actuator.common.sp.Scalar.0.1 (read-only)
  readout esc.temperature: 31.5 (read-only)
```

A mutable register whose value fits a row is a parameter: a boolean by its names, an integer, or a real. The registers Cyphal names `<name><`, `<name>>` and `<name>=` state a parameter's maximum, minimum and default. A string, an array, a 64-bit value and an immutable register are readouts, shown with their values and declared nowhere. Each `uavcan.pub.<name>.id` is an output with the type its `.type` register names, and each `uavcan.sub.<name>.id` an input port. `uavcan.node.id` is the `node_id` pin's register and no parameter.

A device node on a Cyphal/CAN bus names its `node_id`, and the load refuses one that does not with `a device on a Cyphal/CAN bus names its node id`. A value outside a parameter's bounds is refused at load, as `motor.pole_count 80 is not offered: 2..64`. A device on a serial link takes its `node_id` on the connection where it pins one, else the factory default.

`nxs compose` converges each device after the NXS Pods. It reads each declared register and writes the ones the device holds at another value. It then stores them with `COMMAND_STORE_PERSISTENT_STATES`:

```
✓ esc-can0-10 (can can0 node 10)
    set motor.current_max 12.5→20
    set motor.pole_count 14→28
    stored persistent states
```

A device that keeps another value fails, naming the register: `motor.pole_count 28: the device keeps 14`. A device that answers the store with another status keeps its registers its own way, and `compose` notes the status. A device silent at its pinned node-ID on a CAN bus is asked at 125, the factory default. One of its type that answers there is converged there and commissioned to the pinned node-ID, which it takes at its next start. No schedule, image or firmware touches a device, and the `serial` pin guards it as an NXS Pod's does (§5.3).

`nxs describe` reads the declared registers and names each one the device holds at another value. The `--json` tree carries the devices beside the NXS Pods:

```
devices:
  esc-can0-10  can can0 node 10  ok  serial e0e1e2e3e4e5e6e7e8e9eaebecedeeef  fw 2.7
    ! motor.pole_count: 14 (declared 28)
```

## 6. Troubleshooting

Each row is a line `nxs` prints, or what the picture or a topic does. The row gives its cause and the next command. The rows are grouped by the step you are at.

Where a row says to check a coax, a cable or a camera head, do it without power. Take out every NXS Hub's supply, shut the host down and take out its supply (§2.3). Afterwards the host's supply goes in first, and every NXS Hub's once the host has started.

### 6.1 Install and host setup

The lines `nxs install`, `nxs host run install` and a first command on a host print, and the host's own setup.

| Symptom | Likely cause | Action |
|---|---|---|
| `/var/lib/aliensense does not open for this user, so the store read is <home>/.local/state/nxs` on standard error, once a command | the folder is closed to your user, whether it holds a shared store or another program's files. Your commands read the store in your home, and the users the folder opens for read a shared store that stands in it (§3.2). A pipeline that opens a link itself reads the store in your home too and says nothing | the `usermod` line under it, then log in again. The line has none where the folder's group does not open it either |
| `/var/lib/aliensense/cam refuses this user` | your user is not in the shared store's group, or has not logged in again since joining it (§3.2) | the `usermod` line under it, then log in again |
| yakut errors after installing nxs (`ruamel.yaml` conflict) | both tools pip-installed into one site. yakut pins `ruamel.yaml<0.18`, and nxs uses a newer one | install yakut isolated, per §3.4: `pipx install yakut` / `uv tool install yakut` |
| `nxs host: no capture modes for <port>: …` from `generate` on a SiMa Modalix | no declaration stands, or it leaves a camera connector free | copy a rig profile to `/etc/aliensense/suite.yaml` and edit it to the rig (§5.1), then `nxs compose` |
| `nxs host: no capture modes for <port>: NXS Hub '<nxs-hub>' carries no sensor, no installed cam personality describes one, and no NXS Pod of the port has served one` | no cam personality on the host describes the link's sensor | the `nxs install` line under it for a shipped head, or `nxs install <directory>` for a cam personality of your own |
| `<store>/<first> describes <compatible>, and <name> describes it too` from `install` | the store holds a cam personality of that compatible under another name, and a compatible names one personality on a host | the `mv` of the line, which deletes nothing, then the install again. A source can instead take a compatible of its own in `meta.compatible`. A `.nxs` names only the first command |
| `<store>/<folder> holds the source of <name>` or `holds the .nxs of <name>` from `install` | the store holds a personality there in a form that this install doesn't land, and an install deletes no other form | the `mv` of the line, which deletes nothing, then the install again |
| `nxs: <store>/<name> describes <compatible> and hides the shipped <name> for <shipped> by name: move it aside with sudo mv <store>/<name> ~/<name>.aside` on standard error | a personality in the store takes a shipped one's name for another sensor. A camera node of `<shipped>` still runs the shipped one | the `mv` of the line, which deletes nothing. Then install it again under a name of its own |
| `nxs install: no family installed here installs the directory <path>` | no installed family claims the directory, as on a host without the personality family's wheel | the `nxs install` line under it, then `nxs install <path>` again |
| `<store>/<name> describes <compatible> and hides the shipped <name> for <shipped> by name: rename it before you install it` from `install` | the personality takes a shipped one's name for another sensor | rename its directory and its files, then `nxs install` it again |
| `SiMa's libcamera 2.1.3 is not installed: /usr/share/libcamera/ipa/modalix/uncalibrated.yaml is missing` from `up` on a SiMa Modalix | a colour link runs SiMa's own 3A, whose module and generic tuning file SiMa's libcamera installs | `sudo apt-get install libcamera=2.1.3`, then `nxs up` |
| `… commits through its kernel driver, and /dev/nxs-door refuses this user` from a `set`, `up` or `compose` | the kernel door driver runs every commit at the NXS Pod, and its node opens to the operator alone, mode 0600. The user is another one, or no `nxs install` gave the node to this user | `nxs install` as the user who runs `nxs`, which gives the node to that user |
| `<port>/<link>: the store's claims are another user's: run the pipeline as the user who runs nxs` from a camera node's start in the `nxsd` journal or from `nxs-camera <port> <link>`, and `<port>: …` from `nxs-camera <port>` | the store's claims are another user's. Their `run/claims` directory, or `run/` where no claims stand yet, belongs to the user who runs `nxs`, whose commands make `run/` | run it as the user who owns the claims, the user who runs `nxs` |
| `cannot open <bus>: permission denied` from a camera action | your user is not in the `i2c` group, or has not logged in again since joining it | the `usermod` line under it, then log in again |
| `assets 1.0.3 in nxs-assets-1.0.3.tar.gz, tool X.Y.Z` | the assets are another release's | `nxs install`, which fetches the assets of its own version |
| `the assets are build <a>, this nxs is build <b>` from `install`, `run upload` or `up` | the assets were packed by another build of the same version, a development build | install the assets packed with this nxs, or the nxs packed with them |
| `no camera kernel package for <kernel>` | the kernel package is missing, built for another kernel, or without the map's driver a declared NXS Pod or NXS Camera needs | `nxs host run install`, which installs the package for this Jetson Linux release |
| `nxs-jetson 39.2.1+nxsX.Y.Z-1 is installed, and nxs-jetson_39.2.1_arm64.deb carries the newer 39.2.1+nxsX.Y.Z-2` | an install fetched a newer build from the release page, or kept one from a bundle of the tool's version, and did not install it | `nxs host run install`, which installs the newer build |
| `nxs install: nxs-jetson_<l4t>_arm64.deb is <l4t>+nxs<other>-1, and this nxs takes <l4t>+nxsX.Y.Z` | the release page holds the kernel package of another release of `nxs` | the `nxs install --from` line under it, with the directory of this release's offline bundle |
| `nxs-jetson 39.2.1+nxsX.Y.Z-2 is installed, and nxs-jetson_39.2.1_arm64.deb carries the older 39.2.1+nxsX.Y.Z-1` from `install` | an older build of the kernel package lies in the directory `--from` names, or beside the tarball it names | the first line under it, which removes the file, then `nxs install` again. The `apt-get install --allow-downgrades` line installs the older build on purpose |
| `nxs-jetson is built for 39.2.1, and this machine runs <l4t>` from `install` or `host run install` | the Jetson runs a Jetson Linux release that this release of `nxs` does not serve. A `sudo apt upgrade` with NVIDIA's packages not held leads there, to 39.2.2 (§3.2). `nxs install` stopped before it changed anything | on JetPack 6, to go back, the command under it, which installs the release the Jetson ran. To go on, flash JetPack 7.2.1, which is Jetson Linux 39.2.1. On 39.2.2 the flash is the only way, since no earlier release serves it either |
| `libnxs-pod is not at <path>, the path NXS_LIBNXS_POD names` from any command that reaches a device | the variable names a file that is not there. The tool takes no other copy while the variable is set | `unset NXS_LIBNXS_POD`, or set it to the library's path |
| `libnxs-pod is not at <path>, beside libnxs` or `libnxs-pod at <path> does not load (<reason>)` from any command that reaches a device | the personality family is installed, and its wheel carries no libnxs-pod for this host or carries one of another build. A host without the personality family asks for no libnxs-pod | `nxs install personality`, then `nxs describe host` |
| `libnxs-camera is not at <path>, the path NXS_LIBNXS_CAMERA names` from any command that reaches a device | the variable names a file that is not there. The tool takes no other copy while the variable is set | `unset NXS_LIBNXS_CAMERA`, or set it to the library's path |
| `libnxs-camera is not at <path>, beside libnxs` or `libnxs-camera at <path> does not load (<reason>)` from any command that reaches a device | the camera family is installed, and its wheel carries no libnxs-camera for this host or carries one of another build. A host without the camera family asks for no libnxs-camera | `nxs install camera`, then `nxs describe host` |
| `<path>: a runner library loaded before it serves one of its runner names, as a libnxs-pod of an earlier build serves door` | `libnxs-pod` and `libnxs-camera` come from two builds | `nxs install camera`. It installs the personality family's wheel with the camera family's, so both come from one build |
| `nxssrc needs <packages> to build` from `install` | a tool or a GStreamer development file the element's build needs is missing, after the packages apt installed | `sudo apt install -y <packages>`, then `nxs install gstreamer` |
| `this host's GStreamer has no element nxssrc, which the gstreamer node installs` from `host run view` | GStreamer finds no `nxssrc`, as before `nxs install gstreamer` built it | `nxs install gstreamer` |
| `the <host> host package names no ROS 2 for the OS release <release>` from `install` | the host runs an OS release its package names no ROS 2 distribution for | `source <setup file>`, then `nxs install`. The setup file is the one the host package names, `/opt/ros/<distro>/setup.bash` on a Jetson and `/usr/local/ros2/local_setup.bash` on a Modalix |
| `the <host> host's OS release does not read, and its host package names ROS 2 per release (<releases>)` from `install` | the tool reads no OS release on the host, as a Modalix whose `simaai-palette-modalix` package dpkg does not list | `source <setup file>`, then `nxs install`, with the setup file of the row above |
| `~/.local/bin/sima-cli install tools/ros2 exited <code>` from `install` on a Modalix | SiMa's ROS 2 installer failed. Run by hand, it installs ROS 2 and builds no camera node | `~/.local/bin/sima-cli install tools/ros2`, then `nxs install` |
| `~/.local/bin/sima-cli does not run: <error>` from `install` on a Modalix | SiMa's installer is not in the user's site, where its Python package puts it | `pip3 install sima-cli`, then `nxs install` |
| `the linux host package names no ROS 2 distribution, and the shell sourced none` from `install ros2` | a generic Linux host installs no ROS 2 of its own | `source /opt/ros/<distro>/setup.bash`, then `nxs install` |
| `the linux host names no frame library, so the ros2 node has nothing to install` from `install` | the host package names no frame library, so no camera node runs | `nxs install` |
| `no host package claims this machine, so the ros2 node has nothing to install` from `install` | no installed host package claims the machine | `nxs install` |
| `<host>: <act>: this machine has no <program>, which the act runs` from `install` | the host package's install step runs a program the machine lacks, as `udevadm` on a machine without udev | `install <program>`, then `nxs install` |
| `/etc/os-release names no codename` from `install` on a Jetson | the OS release names neither `UBUNTU_CODENAME` nor `VERSION_CODENAME`, and the ROS project builds its apt source package per codename | `source <setup file>`, then `nxs install`, with the setup file of the rows above |
| `ros2-apt-source_<version>.<codename>_all.deb does not fetch: <error>` from `install` | the host reaches no network, as in an offline install from the bundle. The nodes and the camera kernel package are in place, and the `ros2` and `gstreamer` nodes are not | connect the host to the network, then `nxs install`, which installs every node of the release |
| `the ros2 node's packages: apt-get install: <reason>` from `install` | the apt step that installs ROS 2 or the camera node's build packages failed, as while another apt holds the dpkg lock. The camera node is not built, nor the `gstreamer` node after it | `nxs install` once the other apt has ended |
| `the gstreamer node's packages: apt-get install: <reason>` from `install` | the apt step that installs the element's build packages failed, as on a host apt reaches no source for | `nxs install gstreamer` once apt reaches its sources |
| `ros2: the camera node is built without foxglove_msgs, foxglove_bridge: no image_raw/h264 topic and no Foxglove launch on this host` from `install` | the host's ROS 2 carries no Foxglove package, as SiMa's on a Modalix does not, so the encoded node publishes no `image_raw/h264`. A JPEG encoder's `image_raw/compressed` stands. Where the host package lists them, the line above it, `ros2: apt-get install: <reason>`, says why apt installed neither | `sudo apt install ros-<distro>-foxglove-msgs ros-<distro>-foxglove-bridge` where an apt source carries them, then `nxs install ros2`. Otherwise run the Foxglove bridge on another ROS 2 host of the network |
| `nxs ros2: nxs_ros2 builds for a sourced ROS 2, and this shell has none` from `ros2 --package` | the shell sourced no ROS 2 distribution, so the build has no image\_transport to link | `source <setup file>`, then the same command. The setup file is the one the host package names, `/opt/ros/<distro>/setup.bash` on a Jetson and `/usr/local/ros2/local_setup.bash` on a Modalix |
| `nxs ros2: nxs_ros2 needs <packages> to build` from `ros2 --package` | the C++ compiler, colcon, a ROS 2 package or GStreamer's development files are missing | the `sudo apt install` line it names, then the same command |
| `colcon did not build nxs_ros2 (exit <code>)` from `install` or `ros2 --package` | the camera node's sources did not compile against the host's ROS 2 or GStreamer, so no camera node is installed | the `cat` line it names, which prints the compiler's errors from colcon's log |
| `nxs: do not run under sudo; it asks when it needs root` | the tool was run under `sudo` | run it as yourself |
| `<port>/<link>: no personality <compatible> on this host` | the link names a cam personality this host has not installed | the `nxs install` line under it |

### 6.2 The declaration and generate

The refusals of a declaration, from any command that loads it, and the lines of `nxs generate`.

| Symptom | Likely cause | Action |
|---|---|---|
| `… names no host package, NXS Hub, NXS Pod, NXS Module or personality installed here` from a command that reads the declaration | no installed node package offers the node's type | `nxs install <slug>` where it is listed, or `nxs compose`, which asks to install it. Else one of the lines under it, the ones `compose` prints |
| `nodes.<nxs-hub>.parameters.gain: 48.1 is past framos,imx900's 48 dB` from `describe` | the declared gain is past the sensor's ceiling or between two of its steps. Or the port is no synced pair of one sensor kind under frame sync, or declares no `exposure` in free run | the gain or the parameter the line under it names |
| `no declaration at /etc/aliensense/suite.yaml` | nothing is declared | `nxs generate`, or copy a rig profile there |
| `<path>.nodes.<node>.type: '<type>' names no host package, NXS Hub, NXS Pod, NXS Module or personality installed here` | the declaration names a type nothing on this host describes | `nxs install <slug>` where it is listed. Else `nxs install <directory>` for a personality the `nxs-generate-personality` skill writes from the sensor's datasheet. A host node takes one of the `nxs describe <host>` lines |
| `<path>.nodes.<node>.parameters.<parameter>: <value> needs the source of <type>, whose .nxs runs at <value>` from `compose` or `describe` | the Click's or the NXS Module's personality is installed as its `.nxs` alone, and a run parameter's value is a part of its program | `nxs install <directory>` |
| `<path>.nodes.<node>.parameters.<key>: <type> has no parameter or pin <key>` | the block of that type offers no such parameter or pin | a parameter the lines under it name, or `nxs describe <type>` |
| `<path>.nodes.<node>.parameters.<parameter>: <parameter> <value> is not offered: <values>` | the value is outside the parameter's range or list | a value the lines under it name |
| `<path>.connections.<source>[0]: <source> does not feed <target>: lanes: <nxs-hub>.csi_lanes 4 into host.<port>_lanes 2` | the declaration pins different lanes on the NXS Hub's output and the connector | either parameter's value the lines under it name, `csi_lanes: 2` on a Jetson's `cam0` |
| `<path>.connections.<module>.mezz[0]: <nxs-hub>.mezz.csi does not feed <module>.mezz.csi: lanes: <nxs-hub>.mezz_lanes into <module>.mezz.csi, which states no mezz_lanes` | the block the connection feeds states no parameter for a limit its source states, the lanes or the lane rate | `nxs describe <type>`, the line under it, which prints the parameters each port of the block states |
| `<path>.nodes.<nxs-pod>.parameters: an NXS Pod on a Cyphal/CAN bus names its node id` | an NXS Pod connected to a CAN bus states no `can_node_id` | `can_node_id: <0..125>` in the NXS Pod's `parameters` |
| `<path>.nodes.<nxs-pod>: nothing on host reaches the NXS Pod` | no connection from this host reaches the NXS Pod | a connection into its `ser` connector, its `ser.i2c` or its `can` port, as the lines under it name |
| `<path>.connections.<source>[0]: <source> does not feed <target>: out is csi and can0 takes cyphal-can` | a connection joins two ports of different types | the port of the node it feeds that the line under it names |
| `<path>.connections.<source>[0]: <target> is an input and takes one source, and <other> already feeds it` | two sources feed one input | drop one of the two connections the lines under it name |
| `nodes.<nxs-hub>.parameters.mezz_lanes: link A at 120 fps is past the 77.17 fps the NXS Hub's outputs carry it at (the datasheet frame law)` from `describe` | the rate is past what the NXS Hub's outputs carry with the streams declared on them | the rate or the lanes the lines under it name |
| `no node, port or node type <type>: no node or port of the declaration and no host package, NXS Hub, NXS Pod, NXS Module or personality of that name` from `describe` | no installed host package, NXS Hub or personality is of that type | a type the lines under it name, or `nxs install <directory>` |
| `cam1: no node, root or resource answers to it`, with the names that answer under it | the declaration names no such node, and the current generation no such port | one of the names under it, or declare the port (§5.1), then `nxs compose` |
| `kept /etc/aliensense/suite.yaml; cam1 answers and is not declared — declare it in /etc/aliensense/suite.yaml, then nxs compose` from `generate` | an NXS Hub, or a head or NXS Pod on a connector port, answers on a port the declaration does not name. A node behind a declared port's link is named the same way. A port where nothing answers is not named. `generate` never writes a kept declaration, and `--freeze` adds no node | copy the named nodes and their connections from `/etc/aliensense/hardware.yaml`, which the same run wrote, into the declaration, then `nxs compose` |
| `<port>: link B reads not locked and is not in the declaration; nxs generate reads what rides it` from `describe`, with `declared no` in the link's section | the declaration names no serializer on the link, so the NXS Hub's bring-up runs it off, and no cable or power fault follows from it | `nxs generate`, which names what answers on the link, then declare it and `nxs compose` |
| `<port>/<link>: the NXS Hub runs the link off, and no link is held off while the port streams; …` from `generate` | a compose of the other link alone runs the NXS Hub in single-link mode, and `nxsd` runs the port | `nxs down <port>`, then `nxs generate`, which reads the link with the other held off |
| `<port>/<link>: link lock not read` from `generate` | the NXS Hub answered its identity and not the link's lock probe | check the NXS Hub's power and the port's bus |
| `nodes.<nxs-hub>.parameters.sync_source: frame sync runs a pair, and the port has one camera (link A)` from `describe`, `compose` or a `set` of `sync_source`. `up` prints the fact alone | frame sync is declared on a port with one camera link | `nodes.<nxs-hub>.parameters.sync_source: free`. Under the `set` the line names `nxs describe <port>` |
| `<port>: no link <link> in the declaration (declared: <links>)` | the command names a link the port does not declare | connect a camera or an NXS Pod to the NXS Hub's link, as the line under it names, then `nxs compose` |
| `<port>: link <link> carries an NXS Pod and no camera, link <other> a camera; one NXS Hub brings them up together only as a pair` | an NXS Hub's link declares an NXS Pod alone beside a camera link | connect a camera node to the NXS Pod's `head`, or bring the camera link up alone |
| `<path>.nodes.<nxs-pod>.parameters.address: link A's alias 0x32 puts the NXS Pod's alias at 0x32, <other pod>'s strapped NXS Pod door, and two NXS Pods at one address merge` | an NXS Pod's `address` pin straps it at another NXS Pod's alias | each NXS Pod's `address` set to the address it straps, as the lines under it name |
| `<path>.nodes.<nxs-pod>.parameters.alias: 0x46 is link B's source, and two devices at one address merge` | an NXS Pod's `alias` or `door` lands on the NXS Hub's address, a link's source or the NXS Pod's other address | `nxs generate`, which writes each NXS Pod's alias and door |
| `<path>.nodes.<camera>: link B's camera door answers at 0x35, <nxs-pod>'s strapped camera door, and two devices at one address merge` | an NXS Pod's `address` pin straps it where its door lands on the NXS Camera's alias | each NXS Pod's `address` set to the address it straps, the line under it |
| `generate` names no personality for an NXS Pod on a bare bus that runs nothing | the Click is not seated, or the sensor's personality is not among the tool's | seat the Click and retry. The trial's `no answer` lines name the candidates it tried, and the [Click Personality Reference](../nxs-click-personalities/) covers a new one |
| `nxsd (pid 9590) holds every camera bus (<port>) — wait for it` from `generate` (`another nxs run holds every camera bus (<port>) — wait for it` where the lock names no process) | another run held the port's bus past the 20 s wait of `generate`, as `nxsd` does while it brings a port up | `journalctl -u nxsd` for the run, then `nxs generate` once it ends |

### 6.3 Compose and the boot table

The lines of `nxs compose`, of its generation and of the boot table it writes.

| Symptom | Likely cause | Action |
|---|---|---|
| both SerDes-shared NXS Pods refuse compose after aliasing | their `serial` pins were read while the links ran un-aliased. Each pin is a merged read of two boards | re-pin from a fresh `nxs generate`, then `nxs compose` (§5.1) |
| `no image for firmware X.Y.Z` on compose | pin has no matching image in the store | copy the signed image into `/opt/aliensense/firmware/` (§5.4) |
| a firmware or personality file you replaced by hand under `/opt/aliensense` does not reach the NXS Pod, and `nxsd` pushes the earlier one | the generation holds its own copy of each build it flashes and each personality it uploads, and `nxsd` pushes that copy | `nxs compose`, which records the file you replaced in a new generation (§5.11) |
| `<port>/<link>: NXS Pod <nxs-pod> takes firmware <version> from <file>, which carries no build identity, and a schedule flashes an NXS Pod by its build` on compose | an NXS Pod on a camera link is pinned to an image without the identity its port's schedule flashes it by | `nxs install`, whose images carry their identity (§5.4) |
| `runs <build>, not <pinned build>: its port's schedule flashes it — nxs compose` under `✗ <nxs-pod> (<link>)` on compose | an NXS Pod behind a camera link runs another firmware build than its pin names. Its port's schedule flashes it, so compose pushes nothing to it and exits non-zero. A schedule that stopped before the flash, a flash the NXS Pod refused or a `--pod` run, which runs no schedule, leaves it so | `nxs compose`, which runs the port's schedule |
| `runs <build>, not <pinned build>: its port's schedule flashes it, and <file> carries no build identity — nxs install` under `✗ <nxs-pod> (<link>)` on compose | the same NXS Pod pinned to an image without the identity its port's schedule flashes it by | `nxs install`, whose images carry their identity (§5.4) |
| `<file> names imx900, as5047d, which this host has not installed` from `compose` | the declaration names nodes of the release that this host lacks, and nobody answered yes | the `nxs install imx900 as5047d` line under it, or `nxs compose --yes` |
| `… names no node of the release X.Y.Z, and nothing installed here describes it` from `compose` | no node of the release offers the type | the `nxs install <directory>` line under it, after the `nxs-generate-personality` skill writes the personality |
| `<path>.nodes.host.type: '<type>' names no node of the release X.Y.Z, and nothing installed here describes it` from `compose` | no host package of the release or of this host offers the host node's type | the type of one of the `nxs describe <host>` lines under it, or `nxs install` where it is listed |
| `nxsd: <refusal>` in `journalctl -u nxsd` | `nxsd` refused the current generation's declaration at its start, as one an earlier release recorded, or refused one of its roots. A refused generation holds no root, so its ports stay down | the value or the package the refusal names, then `nxs compose`, which `nxsd` serves |
| `the roots are held by <command> (pid <n>): wait for it to end` from `compose` | another process holds the roots, such as an `nxs` command that runs while `nxsd` is stopped. The line names that process | wait for that process to end, then `nxs compose` |
| `<nxs-pod>: compose could not hold the bus of its root <port> (<reason>), so it lands no personality on it` from `compose` | another program held the port's bus past the wait, as `nxs generate` does while it reads the port. Compose tries every other NXS Pod and exits non-zero | `nxs compose` once that program ends |
| `another program holds its bus (<reason>)` under an NXS Pod's `✗` from `compose` | another program held the bus of an NXS Pod on no camera port past the wait of 10 s | `nxs compose` once that program ends |
| `it stopped answering on <route> (<reason>)` under an NXS Pod's `✗` from `compose` | the NXS Pod answered first and then did not, as while `nxsd` joins its link again | `nxs compose`. Where it stays, `nxs describe <port>` |
| `the NXS Pod changed while compose read it` under an NXS Pod's `✗` from `compose` | another program loaded an image into the NXS Pod or flashed it, twice while the compose read it. The step that met the change wrote nothing | `nxs compose` once that program ends |
| the ports stay down at boot, and `journalctl -u nxsd` reads `nxsd: no generation is current: nxs compose records one` | no `nxs compose` recorded a generation on this host, as after the install of this release | `nxs compose` |
| `generation <N> of <date> in <folder> is read: generation <M> of <date> stands in /var/lib/aliensense/generations, and there is no /var/lib/aliensense/cam` on standard error, once a command, or in the `nxsd` journal | the shared store's folder was removed. The tool reads the store in your home (§3.2). Each store counts its own numbers, so the dates tell which generation is the later one | the first command under the line, which makes the folder again. It stops a running `nxsd` before and starts it after. Where you mean the store in your home, the second command moves the other generations aside and loses none |
| the same line ending in `/var/lib/aliensense/cam is no directory` | a file or a link stands in the folder's place, such as a link to a disk that is not mounted. The shared store is a folder of its own, since no program takes a lock through a link | move aside what `ls -l` shows. The next command then names the way to a new folder |
| `no generation in <folder>: generation <N> of <date> stands in <other folder>` from `nxs describe --generations`, `up`, `down`, `compose --rollback`, `nxs-camera` or the `nxsd` journal | the store the tool reads holds no generation, and the other place does. A shared store was made beside the generations in `~/.local/state/nxs`, by the administrator or an earlier release's tool. Or its folder `/var/lib/aliensense/cam` was removed, which the line then says (§3.2) | the command under the line. It is `nxs compose` in a shared store that stands, which records the generation there. Where the folder was removed, it makes the folder again. Run it before a `nxs compose`, which would record a generation in your home |
| `nodes.<nxs-pod>: <personality> runs the model <name>, which the installed assets do not carry` from `compose` | the installed assets lack the model the NXS Pod's personality names, or carry other bytes under its name | `nxs install` |
| `<port>: reboot needed` after `<port>: <files> hold another boot table than the generation's` | the boot table lacked a declared mode, a lane count or an NXS Pod's node at its camera door. Or a change of the lane rate, of the declared frame rate or of the bit depth moved its rows. `compose` installed the overlay | reboot, then the same command |
| `nodes.<host>.parameters.<port>_lanes: <file> holds another boot table than the generation's` from `nxs describe`, after an `nxs compose` that ended with 0 | the port ran the declared `mode` before the compose, set live, or an installed camera personality joined the table (§4.1). Beside `nxsd` the compose installs no table then. The `nxs compose` that `describe` names changes nothing either, and the port's cameras are down after the next reboot | `sudo systemctl stop nxsd`, `nxs down` and `nxs compose`, then reboot when it prints `<port>: reboot needed` (§5.11) |
| `<port>: reboot needed` on a SiMa Modalix, once its overlays are in both boot slots | this boot wrote the port's overlay or U-Boot's `dtbos`, so the booted tree is the one before it. `nxsd` waits for the reboot | reboot, then the same command |
| `host: the boot entry aliensense_gen booted without its overlays` from `compose` | the entry booted, with `aliensense_label=aliensense_gen` on the kernel command line, and the launcher applied none of its overlays. The `fdtoverlay` line under it says why | `nxs compose --fdt <dtb>` |
| `no camera bus is booted` from `generate` | the boot label that starts the camera buses has not booted | `nxs compose`, then reboot when it prints `host: reboot needed` |
| `host: reboot needed` after `host: camera bus mux installed under aliensense_gen (FDT …)` from `compose` | the host booted no camera bus, so `compose` laid the camera kernel package's multiplexer overlay under the generated label. It does so with or without a declaration | reboot, then `nxs generate` or `nxs compose` |
| `<store>: the generation that waits is not made current: <error>` after a reboot, from `nxsd` in `journalctl -u nxsd`, or from `nxs` or `nxs-camera` where no `nxsd` runs | the generation store took no write, as on a full or a read-only file system. The program goes on with the generation that ran before the reboot | free the space or make the file system writable, then `sudo systemctl restart nxsd`, or `nxs describe` where no `nxsd` runs |
| `<store>/waits: names no generation the store keeps` from any `nxs` command, `nxsd` or `nxs-camera` | the note of the generation a `compose` kept for the reboot does not read, as after a power cut. The program goes on with the current generation | `nxs compose` |
| `the boot entry names no FDT and …` from `compose` or `up` | no base device tree declares the booted Jetson module's compatible, or several do | `nxs compose --fdt <dtb>` with the file the line lists for your Jetson module |
| `--fdt <path>: no such file …` from `compose` or `up` | the path names no file on the host. Nothing was written | `ls /boot/dtb /boot/*.dtb`, then `nxs compose --fdt <dtb>` with a file it lists |
| `dropped <path> from aliensense_gen: no such file …` from `compose` or `up` | the boot label named an overlay file that is not on disk. The install wrote the label without it | none: the line is a note |
| `jetson-boot needs root, and no terminal can ask` from `compose` | sudo could not ask for the password, because the command ran without a terminal | run the command in a terminal, or the `sudo sh …` line under the refusal |
| `<port>: dropped <file> from aliensense_gen: port cam0 is not declared` from `compose` | the boot label carried the overlays of a port the declaration does not name, such as the port an NXS Hub moved away from. The tool dropped them | reboot, then the same command |
| `<encoder>: the <host> host states no <codec> row that takes <encoding>` from `compose`, after `<encoder>: the <host> host's row <element> is skipped, since this machine's GStreamer holds no <element>` | no element of the host's rows for the codec is in the machine's GStreamer registry | install GStreamer's plugins with `jpegenc` (`gstreamer1.0-plugins-good`) or `x264enc` (`gstreamer1.0-plugins-ugly`), then `nxs compose` |
| `cannot fetch <url> (<reason>)` from `compose` | the vendor's tuning override could not be downloaded | copy the file where the line names it (its sha256 follows), then `nxs compose` |

### 6.4 A port's bring-up

The lines of `nxs up`, `nxs describe <port>` and a `set`, and of `nxsd`'s bring-up in its journal. Where a row says to check a coax, a cable or a camera head, do it without power. Take out every NXS Hub's supply, shut the host down and take out its supply (§2.3). Afterwards the host's supply goes in first, and every NXS Hub's once the host has started.

| Symptom | Likely cause | Action |
|---|---|---|
| a camera driver's control is refused, or a commit on the camera door ends FAULT | the map an NXS Pod serves and the driver's view of it differ | `nxs <nxs-pod> run check` proves the NXS Pod's NXS Pod door against the description it serves over I²C, and the camera door beside it. It prints one line per check, `✓`, `✗`, or `–` for a skipped check, under the word of the cells the check proves. It ends on `ok` or `N checks failed` (Interface Description §9). On an NXS Camera's bus, where no NXS Pod answers, `nxs -t i2c -b <bus> run check` proves the map at `0x31` against the description it serves. Run it first after a power cycle, so its power-up check reads the state the camera powered up in |
| a camera action refuses with a fact line and ` -` lines under it | the configuration is outside the laws, or the link is not up. The lines under the fact are the alternatives | run one of the alternatives |
| `cam0: the bring-up stopped: up <n>: <nxs-hub> vlock: …` from `up` | a head holding stale state through a byte-perfect program, or a link that never trained. Under `nxsd` the NXS Hub's `reset` and the bring-up run once more, at once for a required link | power-cycle the NXS Hub, then `nxs describe <port>`. Set the camera node's `type` and run `nxs compose` if the head is not the declared part. A head that stays dark is unpowered or miscabled |
| `NXS Pod A: never came up, nothing to park` from `down` | the NXS Pod's last run never brought its head up, so its park would fault the NXS Pod | none: the line is a note and the port is parked |
| `… fps is outside <mode>'s <range>` from `up` or `describe` | the declared rate is outside the mode's range on the port: the datasheet frame and the lanes at its line | declare a rate inside it. `nxs describe <camera>` prints the range. Past a pair's ceiling the refusal names each shape that takes the rate: `link A alone`, or `4 CSI lanes` |
| `cam1/A: 15 fps leaves 53.71 ms between frames after a 12.96 ms readout, past host.cam1_frame_gap's 44.6 ms, …` from `up`, `compose`, its dry run or `set` on a Jetson | after a gap past the connector's `<connector>_frame_gap` row, the capture stack loses the first 1.05 ms of every frame of the link. The gap is what the frame leaves after its readout of V\_TR lines | the rate the line under it names, the lowest the link takes whole |
| `4 capture channels take 1997 MiB of the 1788 MiB CMA pool: …` from `up` on a SiMa Modalix | the receiver's DMA guard runs at the kernel's 48 MiB a buffer, where the host's udev rule sets 32 | the `sudo tee` line under it, then `nxs up <port>` |
| `<port>/<link>: 60 fps asked, 58.1 delivered` from `up`, one line per link, or `<port>: 60 fps asked, 58.1 delivered on A, 57.9 on B` from a `set` of `sync_source` or `sync_fps` | the rig delivers less than the laws admit at that rate. `set` puts back what ran before | after a `set`, the `set` line under it, at the highest whole rate at or under the lowest rate delivered. After `up`, the `nxs describe <port>` line under it |
| `<port>: 30 fps asked, 30.0 delivered on A, 43.5 on B` from a `set` | the port runs a frame sync, and link B's head takes no trigger. It free-runs beside the pulse, so no `sync_fps` paces it | `nodes.<nxs-hub>.parameters.sync_source: free`, then `nxs compose`, or a head with a trigger input on the link |
| `<port>/A: 50 fps asked, none delivered` from `up` on a camera on the connector, with `EMBED_INFRINGE` in the capture daemon's journal | the personality declares fewer embedded-data lines than the sensor emits | set `embedded_lines` on its capture rows ([Cam Personality Reference](../nxs-cam-personalities/)) |
| `<port>/<link>: the ISP has no preset of 2064x1552 RAW10, and its RAW10 presets are 1920x1080, 2048x1080, 2432x2048` from `up` on a SiMa Modalix | the ISP opens a colour link's context at its presets' sizes alone. `nxs compose` refuses a declared size it lacks, so a door that runs another mode than declared meets it | a mode at a size the line names, then `nxs compose` |
| `<port>: the bring-up stopped: <report>` from `up` | the bring-up ended without the port up, and the report names the step and its fact | `nxs describe <port>` |
| `nodes.<nxs-hub>.parameters.exposure: exposure is not declared: under frame sync the trigger's pulse sets the exposure` from `compose`, which goes on without the value, or `describe` | under frame sync the trigger's pulse sets the exposure, so the NXS Hub takes no declared `exposure` | drop the NXS Hub's `exposure` from the declaration, as the line under it says, then `nxs compose` |
| `<port>: under frame sync the exposure is the trigger pulse's low time at 30 fps; …` from a `set` of `exposure` | under frame sync the pulse sets the exposure at the rate. Under `external` the driver's pulse sets it, and a driver that states no `width_us` is named in the line | a way under the line, a higher rate (`nxs <nxs-hub> set sync_fps=77`) or free run, or less light for a shorter exposure. Under `external`, the driver's `width_us`, or free run where the driver states none, and never a rate |
| `nodes.<camera>.parameters.gain: gain is not declared: behind an NXS Hub the cameras run the NXS Hub's gain` from `compose`, which goes on without the value, or `describe` | the port's links run one gain, the NXS Hub's | drop `gain` from the camera's node, as the line under it says. Declare the NXS Hub's `gain` in its place, then `nxs compose` |
| `<port>: the NXS Hub's declared gain locks links A and B at 20.0 dB`, `<port>: the camera's declared gain locks the link at 20.0 dB` or `<port>: link A's capture session decides the pair's gain and nxsd copies it to link B` from a `set` of `gain` | the port's links run one gain, or a camera on a connector runs its declared gain | declare the `gain` the line names, then `nxs compose`. On a followed pair, set link A's `auto_exposure=off`, then its `gain`, or its `gain` alone where that loop is off already |
| `<port>/<link>: the image processor's auto exposure sets exposure on this link, in <session>` from a `set` of `exposure`, or `sets gain` from a `set` of `gain` | the host's image processor runs its exposure loop on the link, which writes both on every frame | `nxs <camera> set auto_exposure=off`, the line under the refusal, then the same `set`. `nxs describe <port>/<link>` reads the values the loop holds |
| `… is bound to a kernel driver that does not serve this device` | the camera door's driver reads no map it serves there, of another release or no door at all | `nxs describe <port>` |
| `… reads BUSY with no commit of this host in flight` | a run outlasted its painted bound, or a controller outside this host commits on the NXS Pod. Every commit of this host is ordered, so a retry changes nothing | `nxs describe <port>` |
| `… stayed busy past its painted bound` | the NXS Pod's run outlasted the bound its commit painted | `nxs describe <port>` |
| `<nxs-pod>: the head on its head connector answers and fails the probe of imx900` from `describe` | the head behind the NXS Pod is another part than its cam personality's | see that the head is the one the declaration names, or take the camera's node out of the declaration |
| `<port>/<link>: no NXS Pod answers at 0x32 on <bus>, and the port is not up` from an action addressed at the NXS Pod (`run upload`, `run view`) | the NXS Pod rides a link of a port that is not up, so no alias reaches it | `nxs compose`, which brings the port up and maps the aliases. `run firmware` pushes where the NXS Pod straps instead (§4.5), unless the NXS Hub's lock of the link does not read |
| `<port>: the bring-up stopped: up <n>: <nxs-pod> timing: the block's run did not end within the run's wait` from `up` | the NXS Pod took the run and reported no end within the schedule's 30 s wait. `up` aborted the run and parked what the schedule started | `nxs describe <port>` names what the NXS Pod's NXS Pod door says |
| `<port>/<link>: <fact>: the port comes up without it` from `up`, after `<port>: degraded, generation <N>`. `<fact>` is the first fact a block of the link reports, else `its up schedule failed at step <n> (<block> <entry>): <cause>`. On a link whose camera node is `required: true`, `up` prints `<port>: the bring-up stopped: up <n>: <block> <entry>: <fact>` | the commit of a declared gain on the link's camera failed. The port comes up on its other links. With every link down, `up` prints `<port>: no link came up`, then each link's fact | check the link of that block, then `nxs up <port>` |
| `<port>: the last bring-up by nxsd stopped 43 s ago: <reason>` from `describe` | the daemon's last bring-up of the port ended on the reason, and a link still reads unknown | `nxs compose` |
| `<where>: MISMATCH: declared <sensor>, answers as <other>` from `generate`, with `set nodes.<camera>.type: <other> in <path>, then nxs compose` under it | the head is not the declared sensor | check the head, or set the camera node's `type` as the line under it names |
| `<port>/<link>: parked (declared <sensor>)` from `describe`, or `gmsl.<link>: parked, <cause>` in the `nxsd` journal, its cause naming `<block>: the head is another part than <personality>` | the head's probe reads another part than its cam personality's. A bare head is named `<port>/<link>`. The executor parks the link, and the port runs on its other links | the camera node's `type`, then `nxs compose` |
| `<port>/<link>: <mode> boots on no row of this port's table (the table carries one pixel format, …)` from a `set` of `mode` | the table carries the pixel format the declaration runs, and the mode asked is of another | the camera node's `mode` on every link of the port, then `nxs compose` and the reboot. Or a mode the lines under it name |
| `<port>: nvargus-daemon serves no run` from `up` or `compose` on a Jetson, with `sudo -n systemctl restart nvargus-daemon.service` under it | in 15 s systemd named no run of nvargus-daemon that had served for 3 s. So the port's `setup` built no tuning, or its `up` wrote no capture record | `sudo systemctl restart nvargus-daemon.service`, then the same command again |
| `nvargus-daemon: cannot restart: <why>`, with `nxs install` under it, from a port's `recover` program | the operator's rule refused the restart of nvargus-daemon. `<why>` is the first line `systemctl` printed, else its exit status | `nxs install`, which lays the operator's rule |
| `<port>: no parameter set was written for mode <n> of <modes>: <cause>` from `up` or `compose` | the tuning build in the port's host setup wrote no parameter set for that mode on JetPack 7.2.1. The cause names the capture daemon's last log lines, or `mode <n>'s daemon did not end at SIGTERM in 8 s nor at SIGKILL in 4 s` | `nxs up <port>` |
| `<port>: the capture daemon's configuration mode on L4T 39.2.1 needs NVIDIA's camera hotfix (<file> is absent)` from `up`, `compose` or the `nxsd` journal | a file of the hotfix is not in place, so the port's tuning build left a mode without its parameter set | install the hotfix (§3.2), then `nxs up <port>` |
| `<port>: nvargus-daemon: did not stop in 128 s` from `up` or `compose` on a Jetson | the stop of the capture service before the tuning build did not end. The build ran no session, and it starts the service again | `nxs up <port>` |
| `<port>: the capture service refused <file>: it holds no parameter set for booted mode 0, so the service serves none of <port>'s cameras and numbers the other ports' without them` from `describe` or the `nxsd` journal | the file under the port's badge was made for another table, such as the one booted before the last `compose`. An `up` that finds no other file to build stops on this line, and no count opens the other ports' cameras for the port's | `nxs up <port>`, which builds the configuration for the booted table |
| `<port>: the capture service's journal did not read, so the configurations it refused are unknown and it numbers no camera the tool can name` from `up` on a Jetson | the port's `up` could not read nvargus-daemon's journal of its running run, so it wrote no capture record | `nxs describe <port>` |
| `nxs up <port>` or `nxs compose` does not end on a Jetson, and `nxs describe <port>` reads `nxsd is bringing the port up` for more than five minutes | nvargus-daemon does not answer, and the count of the camera's frames waits for it | `pkill -f nxs.camera.link_count` first, then `sudo systemctl restart nvargus-daemon`. `nxsd` then brings the port up by itself, in about a minute |
| `<port>: the capture daemon names no count of its cameras, so it numbers no camera the tool can name` from `up` on a Jetson | nvargus-daemon does not answer the count of its cameras, as after it broke while a port stopped | `sudo systemctl restart nvargus-daemon`. `nxsd` then brings the port up by itself. Without `nxsd`, run `nxs up <port>` |
| `the roots are held by <holder>: wait for it to end` from `up`, `down`, `set`, `run` or `compose` | no `nxsd` answers on its socket, and another `nxs` command holds the roots. `<holder>` is that command's line with its pid. Under `nxsd` the commands do not refuse, since `nxsd` runs one action at a time and the others wait | the same command once the other one ends |
| `nxsd (pid <pid>) is starting: run this again` from `up`, `down`, `set`, `run` or `compose` | `nxsd` holds the roots and does not answer on its socket yet | the same command again |
| `<port>/<link> is held by <holder>: stop it, then run this again` from `up` or `set mode=` | no `nxsd` runs, and another process holds the claim of a consumer row of the port or of one of its links. A pipeline that opens the link itself holds it | end that process, then run the command again |
| `<port>: generation <N> holds no image of <port> at <node> mode=<row>` from `set mode=`, with `nxs compose` under it | the generation holds no image of the port at the row the set names | `nxs compose` of a declaration that names the row |
| `<port>/<row>: ignored SIGTERM for <ms> ms: killed (pid <n>)` in the `nxsd` journal | a consumer row's processes, a camera node among them, did not end within the row's grace after SIGTERM. The grace is 8192 ms unless the row states another, and the daemon then sent SIGKILL | none: `journalctl -u nxsd` names the node's last lines |
| `<port>/<row>: ended <n> times before it counted a frame: it waits for its resource or a need to rise` in the `nxsd` journal | a consumer row, such as a camera node, ended before it counted a frame on each start its row allows in a row. `nxsd` starts it again once its resource comes up again or a need for it rises | `journalctl -u nxsd`, which holds the row's exits and the lines its processes printed |
| `the owner's store answered <name> with another image than build <crc>` on a link's line from `describe`, or in the `nxsd` journal | the class of a camera personality of one's own carries another name than its directory. An underscore is enough, as `my_cam` for `MyCam` | name the directory, its files and the class alike, `mycam` and `Mycam`. `nxs install ./mycam` prints the command that moves the earlier one aside. Run both, then `nxs compose` and the reboot it asks for |
| `<nxs-pod>/time: cannot start nxs-time-push: No such file or directory` in the `nxsd` journal | no camera port reaches the NXS Pod, and `nxsd` keeps no time of such an NXS Pod (§5.7). Nothing is missing from the install | none for the samples. To keep its time, serve it by hand (§5.10) |
| `nxsd: the connection ended before nxs <action> did (<reason>): journalctl -u nxsd` from a command `nxsd` runs | `nxsd` stopped or restarted inside the command, so the command did not learn how its action ended. It exits 1 | `journalctl -u nxsd`, then `nxs describe` and the same command |
| `<port>: the capture daemon numbers 2 of the tree's 4 cameras: link A on capture 1, link B on capture 0` from `compose` or `up` | the capture daemon left another port's cameras out as it started. It does so for a port whose configuration is not built yet, as at the first start of a rig with two ports. It does so for one with a dead NXS Pod too. The port's links run on the daemon's numbers | none: the line is a note |
| `<port>: the capture daemon names no count of its cameras, so it numbers no camera the tool can name` from `compose` or `up` | the daemon gave no count of its cameras, so the port's capture ids are unknown and `up` takes none. On a Jetson nvargus-daemon broke while a port stopped. Or NVIDIA's `nvarguscamerasrc`, which runs the count, is missing, as after a flash without `nvidia-l4t-gstreamer` | `sudo apt install -y nvidia-l4t-gstreamer="$(dpkg-query -W -f='${Version}' nvidia-l4t-core)"` where `gst-inspect-1.0 nvarguscamerasrc` finds no element. Then `sudo systemctl restart nvargus-daemon` and `nxs up <port>` |
| `<port>: the capture daemon numbers <n> of the tree's <m> cameras, and <k> have a sensor and a configuration, so it numbers no camera the tool can name` from `compose` or `up` | the daemon's count disagrees with the sensors the kernel registered and the configurations it takes, as after an NXS Pod went dead | `nxs describe <port>`, then `nxs up <port>` |
| the frames do not arrive, and `nxs describe <port>` reads `video no` under a link that reads `locked yes` | the link locks, and the NXS Hub's pipe of that link gets no video from the head | check the head's power on that link, then `nxs up <port>` |
| `<port>/<link>: its up schedule failed at step <n> (<nxs-hub> vlock): connection timed out, errno ETIMEDOUT (110)` | the head holds stale state, and one recovery did not clear it | power-cycle the NXS Hub |
| `<port>: nxsd is bringing the port up, started <n> s ago` from `describe` | `nxsd` builds the port's configuration before its links, as after a boot. On a Jetson the build takes about two minutes | wait, then `nxs describe <port>` |
| `<port>/A: 30 fps asked, none delivered` from `up`, with no capture-stack error | on a Jetson the capture daemon opened the link and handed out no frame | `sudo systemctl restart nvargus-daemon`, then `nxs up <port>` |
| `<personality>: the personality offers no mode '<mode>'` from a camera action | the cam personality carries no block for that mode | a mode the lines under it name, then `nxs compose` |

### 6.5 The picture and the delivered rate

What the picture or the delivered rate does while the port reads up.

| Symptom | Likely cause | Action |
|---|---|---|
| the picture's brightness jumps between frames in a recording | at this rate the capture stack delivers frames that alternate between full and short | another rate, `nxs <camera node> set fps=<rate>`, then a recording of a minute again |
| a dark band across the last rows of the picture, `PIX_SHORT` in `journalctl -u nvargus-daemon` | at this rate the capture stack cuts the frames' last rows | a lower rate, which runs a longer frame |
| a horizontal seam across the picture where the scene moves, `EMBED_INFRINGE` in `journalctl -u nvargus-daemon` | the cam personality declares fewer embedded-data lines than the sensor emits, so the top of a frame stays stale | `embedded_lines` on its capture rows ([Cam Personality Reference](../nxs-cam-personalities/)) |
| under frame sync one link shows a thin strip of picture on a black, frozen frame | the frame ran too close to the trigger's period, so a trigger landed on the readout. The head's output to the serializer did not recover | `nxs up <port>`. A `set` of `sync_source` alone does not heal it |
| under frame sync the picture is far too bright, and auto exposure changes nothing | the trigger pulse's low time sets the exposure at the rate, and the head ignores its shutter register | a higher rate, `nxs <nxs-hub> set sync_fps=50`, or less light |
| the delivered rate falls below the declared one in a dim scene | the capture stack's auto exposure lengthens the frame when the exposure it wants outgrows it | light the scene |

### 6.6 A pulled cable or a lost link

The lines of an NXS Hub, a head or an NXS Pod that does not answer, and of a link that falls. Where a row says to check a coax, a cable or a camera head, do it without power. Take out every NXS Hub's supply, shut the host down and take out its supply (§2.3). Afterwards the host's supply goes in first, and every NXS Hub's once the host has started.

| Symptom | Likely cause | Action |
|---|---|---|
| `<port>/<link>: No such device` from `up`, with `nxs describe <port>` under it | after an NXS Hub power cycle the capture stack lists no device for the link, though the link locks | `sudo systemctl restart nvargus-daemon`. Reboot the host where the link stays absent |
| `<port>: the NXS Hub does not answer` from `generate`, `describe`, `up` and `compose` | the NXS Hub has no power, its cable to the host is off, or an NXS Module on its 50-pin connector holds its bus | check its power, its cable and the 50-pin connector, then `nxs up <port>`, or `nxs generate` for a new rig |
| `<port>/<link>: no head answers at 0x1a` | the head is unpowered or its cable is off | check the cable and power on the link |
| `<port>/<link>: no head answers at 0x1a on NXS Pod <name> (<personality>)` from `describe` | the head behind the NXS Pod is unpowered or its cable is off | check the cable and power on the link |
| `<nxs-pod>: no head answers on its head connector (imx900)` from `describe` | the head behind the NXS Pod is unpowered or its cable is off. The Click measures on. After the boot the NXS Pod probes the head only inside a configure | connect and power the head, then `nxs up <port>` or a power cycle. Or take the camera's node out of the declaration |
| `<link>: link not locked` from `generate` | the NXS Hub reports no lock on the link, so nothing behind it is read | check the coax and the power on the link |
| `<port>/<link>: no NXS Pod answers at 0x32 on <bus>` with `nxs describe <port>` under it | the port is up and the NXS Pod does not answer at its alias | `nxs describe <port>` names the link's NXS Pod and what answers |
| `<port>/<link>: nothing answers on link B (no lock at 6 or 12 Gbps)` from `up`, and the port refused | the construction locked no serializer on a link whose camera node is `required: true` | check the coax and the head's power on link B. Without `required: true` on its camera node the port comes up without the link (§5.11) |
| `<port>/<link>: down (the link went down), joining when the link locks` from `describe`, or `gmsl.<link>: down, not ready` in the `nxsd` journal | link B lost its lock, and the port runs degraded on the links that did not | check the coax and the head's power on link B. The executor's tick joins the link by itself once it locks (§5.11), and its `recoveries` count on the `describe` line tells how often it fell |
| the NXS Hub's error LED is lit while the streams run | a coax line fault, a control channel past its retransmit limit or a frame-sync error on a link. The pin latches until the next bring-up. Decode errors the link's error correction hides never light it, and a lost video line does not either | `nxs describe <port>` prints `errors N` on each link's line while `nxsd` runs the port. `N` totals the latched errors of every status read since `nxsd` brought the port up, and never falls until the next bring-up. The NXS Hub's table shows each link's `fec_fixed` row, the bit errors its correction fixed, and its `fec_lost` row, the blocks it could not fix. A nonzero `fec_lost` means blocks of the stream were lost on that link, so check the coax and its connectors. A serializer register, such as `MIPI_ERR_A` or `CSI_ERR_L`, names a fault on the head's side of the link |
| `gmsl.<link>: <nxs-hub> recover: a second edge within 60000 ms: reset is due for the owner's port look` in the `nxsd` journal | a link fell twice inside 60 s with no other link up: a marginal cable, or a head that holds stale state | none for one line. If it repeats, check the coax and the head's power on the link the line names |
| `<port>/<link>: <fact>: the port comes up without it` from `up`, after `<port>: degraded, generation <N>`. `<fact>` is the first fact a block of the link reports, else `its up schedule failed at step <n> (<nxs-hub> vlock): <cause>`. On a link whose camera node is `required: true`, `up` prints `<port>: the bring-up stopped: up <n>: <nxs-hub> vlock: <fact>` | the frame sync waited for the video lock of each link it paces, and the link's wait ran out. The port comes up on its other links. With every link down, `up` prints `<port>: no link came up`, then each link's fact | check the coax and the head's power on the link, then `nxs up <port>` |
| `<port>/<link>: <sensor> <mode>, down (its join failed at step <n> (<step>), errno <name> (<n>)), parked: nxs up <port>` from `describe`, or `gmsl.<link>: parked, its join failed 3 times in a row` in the `nxsd` journal | the link locks, and its join failed three times in a row, at any step and with any errno. The executor parks the link, and the port runs on its other links | mend what the step and the errno name, then `nxs up <port>`. A new lock of the link joins it again too |
| `<port>: the bring-up stopped: up <n>: <nxs-hub> <entry>: <nxs-hub>'s Max96792a entry <n> at 0x6a ended VM_POLL_TIMEOUT at <register> (device 0x6a, pc <n>)` from `up` | a wait of the NXS Hub personality's program ran out at the register named | check the coax and the power on the port, then `nxs up <port>` |

### 6.7 An update from an earlier release

The lines a host, a declaration or an NXS Pod of an earlier release meets. §3.7 gives the steps in order.

| Symptom | Likely cause | Action |
|---|---|---|
| `device speaks the host interface of release X.Y.Z; this nxs speaks release 1.x only` | the `nxs` tool and the NXS Pod firmware are different releases | install the matching `nxs` (§1), or bring the NXS Pod to this tool's release with `run firmware` (§4.5). The tool refuses a mismatched contract before it can misread the device. `describe` and the `firmware`, `bootloader`, `reboot` and `confirm` programs stay available, so a mismatched NXS Pod can still be identified and updated in place |
| repeated reboots after an update | new image failed self-confirm | the NXS Pod rolled back automatically. Re-push a good image |
| `the CAMERA socket holds a cam personality this nxs cannot read (…)` from `describe` or `up` | the socket's image was compiled by another release of the tool | `nxs compose`, which uploads the declared personality over it (§5.11) |
| `<port>: its capture file names the frame library <path>, and the installed <host> package lays <path>` from `up`, `install` or the `nxsd` journal | the host package was installed at another path after the `compose`, and the generation names the library where the compose found it | `nxs compose` |
| `generation <N> was recorded by an earlier release, and this release does not read it` from `describe` or `compose --rollback` | an earlier release of the tool composed the generation | `nxs compose` composes the present `suite.yaml`. For the rig of generation `<N>`, put its declaration in place first (§5.11) |
| `… the kernel door driver on this host offers no /dev/nxs-door` | the camera kernel package installed predates the node | `nxs install`, which installs the release's camera kernel package |
| `the declaration on this host is /etc/aliensense/suite.yaml, and <home>/.config/aliensense/suite.yaml is not read here` from `compose` or `describe` | a declaration written under `~/.config/aliensense/` on a Jetson, which reads `/etc/aliensense/suite.yaml` alone | the command the line under it names, which moves the file and its `hardware.yaml` to `/etc/aliensense/`. It makes the directory first as `nxs compose` does, where it does not exist yet (`sudo install -d -m 2775 -g i2c /etc/aliensense && mv …`) |
| `<port>/<link>: NXS Pod @0x32: its firmware predates <personality>'s image format` from `up` or a `set` of `mode` | the NXS Pod runs firmware of an earlier image format than the declared personality's | the `run firmware` line under it, or `nxs compose` |
| `NXS Pod runs firmware <identity>; this nxs needs vX.Y.Z or newer — push it: nxs <nxs-pod> run firmware <file>` | the NXS Pod runs firmware older than this tool drives | the `run firmware` the line prints |
| `nxs --version` names an earlier release after the install line | another `nxs` comes first on the `PATH`. The install line replaces the `~/.local/bin/nxs` of release 1.0's `pip install --user` | `command -v nxs`, then remove the file it names |
| `nxs: command not found` after `python3 -m pip uninstall -y nxs` | the uninstall ran after the install line. It removes `nxs` and `nxsd` from `~/.local/bin`, whichever install wrote them last | the install line again (§3.7) |
| `ERROR: pip's dependency resolver does not currently take into account all the packages that are installed`, with lines that end in `which is incompatible`, from pip's install line | the node packages of the earlier release stand beside the new tool until `nxs install` replaces them. The tool itself is installed where the last line begins with `Successfully installed` | `nxs install` |
| `error: externally-managed-environment` from `python3 -m pip uninstall -y nxs` | Ubuntu 24.04's Python, on JetPack 7.2.1, refuses pip's changes outside a virtual environment, an uninstall too | `python3 -m pip uninstall -y --break-system-packages nxs`, which removes the package from the user's own packages |
| `<path>: this declaration is from before NXS 1.3.0: nxs generate --draw draws it` from any command that loads the declaration, or the `nxsd` journal | a declaration of release 1.0, 1.1 or 1.2 | move the file aside, then `nxs generate`. `nxs generate --draw` does both and keeps it as `suite.yaml.before-draw` |
| `<path>.nxs: the declaration is of release <M.N>, and this tool of <release>` | the declaration is of another major release | the `nxs` of that release, or move the file aside, then `nxs generate` |
| `<nxs-pod>: runs firmware of an earlier interface; nxs compose updates its firmware` from `generate` | the NXS Pod runs the firmware of release 1.0, 1.1 or 1.2, and `generate` declared it | `nxs compose` |
| `! interface: release <M.N>, an earlier interface; nxs compose upgrades it` under an NXS Pod in `describe` | the declared NXS Pod runs the firmware of an earlier release | `nxs compose` |
| `nxs: the NXS Pod runs firmware of an earlier interface — <step>` from a program | every program but `firmware`, `bootloader`, `reboot` and `confirm` refuses such an NXS Pod | the step: `nxs compose` for a declared NXS Pod, `nxs generate` for an address no declaration names |
| `NXS Pod <nxs-pod>: its bootloader takes the development key, and the image is signed with the release key` from `compose` or `up` | the NXS Pod runs a development build, whose bootloader takes the development key | reflash the release's bootloader and application over a debug probe, as the line under it says |
| `NXS Pod <nxs-pod>: its bootloader takes the release key, and the image is signed with the development key` from `compose` or `up` | the firmware the store holds is a development build | `nxs install`, which lays the release's firmware |
| `NXS Pod <nxs-pod>: the push did not take: the NXS Pod answers <build>` | the NXS Pod's bootloader refused the image or rolled it back. The port pushes it no more while it answers that build | reflash the release's bootloader and application over a debug probe |
| `<nxs-pod>: the NXS Pod at <address> answers <byte> at 0x19, a build no push updates` from `compose` | the NXS Pod runs a development build, whose header no update reads | reflash the release's bootloader and application over a debug probe |
| `<path>: its facts do not read; nxs personality check <path> names why, nxs install ./<name> replaces it` from `install` | a personality you installed under an earlier release, which the install keeps | `nxs personality check <path>`, edit what it names, then `nxs install ./<name>` |
| `<name>.yaml.meta.kind: 'unit' is not one of ['click']` from `personality check` | a personality of release 1.0, whose kind is `unit` | `meta.kind: click` in the source, then `nxs install ./<name>` |
| `nxs <words>: a command of release 1.2.0; next: <command>` | a command line this release does not have | the command the line names |
| `nxsd runs build <old> and this tool build <new>` | `nxsd` runs the tool installed before | `nxs install`, which restarts `nxsd` |

### 6.8 NXS Pods, Clicks and their transports

The lines of an NXS Pod on its serial, CAN or I²C link, of its Click and of its status LED.

| Symptom | Likely cause | Action |
|---|---|---|
| an NXS Pod's `describe` times out (serial) | wrong port or baud | the port from §3.1. The link is 460800 8N1 |
| an NXS Pod's `describe` times out (CAN) | the host timing differs from the NXS Pod's active profile, or the MTU is wrong | read the NXS Pod's profile over serial/I²C (`run commission --show`). Bring the interface up per §3.3 with matching rates and `--mtu` |
| a scripted `nxs` command reports the NXS Pod absent on Cyphal/CAN, seconds after one that worked | each run is a new Cyphal node reusing the host node-ID. Its transfer-IDs start from the clock, and at times the first one repeats the last the NXS Pod took from that node-ID. The NXS Pod discards a repeat of one it saw in the last 2 s as a duplicate. CAN only, since the serial link keeps no such state | leave more than 2 s between commands, or give each run its own host node-ID: `--local-node-id` / `$NXS_LOCAL_NODE_ID` |
| any CAN command fails naming `No buffer space available` | the interface is not getting frames onto the bus, its transmissions unacknowledged | `ip -details -statistics link show <iface>` confirms it as `ERROR-PASSIVE`: terminate the bus (§4.3) and set explicit `sjw` and `dsjw` (§3.3) |
| CAN link unstable, error frames under load | the bus is not terminated. The NXS Pod's termination is off by default | terminate both physical ends: `set can-term=on` at the end NXS Pods (§4.3), or external 120 Ω |
| NXS Pod absent from `i2cdetect` | a wrong connection or bus number | check §3.2. The NXS Pod answers at `0x30` |
| `image format X.Y, this tool builds ...` on `run upload` | stale compiled artifact | run the printed command: `nxs <nxs-pod> run upload <name>` |
| `Uploaded, but its probe passed and the personality has not measured yet` | the sensor passed its probe and sent no sample in 6 s. Its interrupt line has no physical connection to the pin the personality names, or the personality never enables its data-ready interrupt | check the INT line and the personality's interrupt setup. `nxs compose` prints the same fact for a deployed personality |
| `<nxs-pod>: no Click answers in its socket (iam20680)` from `describe`, and as a bare `describe`'s finding over the declared panel | nothing acknowledges on the NXS Pod's mikroBUS socket: no Click is installed, or it is not pushed down. The camera runs on, and the NXS Pod probes the socket every second | install the Click or push it down. The NXS Pod takes a register Click within 3 s, and a stream Click within twice its probe's deadline plus one second. Or take the Click's node out of the declaration |
| `<nxs-pod>: the Click in its socket answers at 0x69 and fails the probe of iam20680` from `describe` | a part answers on the NXS Pod's mikroBUS socket and fails the probe of the declared personality. The NXS Pod probes it again every second | see that the Click is the one the declaration names, or take the Click's node out of the declaration |
| `<nxs-pod>: no Click answers in its socket, or it is not the one the declaration names (iam20680)` from `describe` | the Click's personality binds SPI, which latches no address, and an empty socket fails the probe as another part does | see that the Click is installed and pushed down, and that it is the one the declaration names |
| `Uploaded, but the personality did not come up` | sensor missing, or a wrong bus connection | check the mikroBUS connections and the sensor's address in [Device Reference §4](../nxs-device-reference/). The LED blinks at 4 Hz while the probe fails |
| status LED static dark, or lit for longer than 10 s | NXS Pod not executing | check power and reset. Reflash via recovery (§4.5): no firmware or bootloader state renders a static dark LED |
| status LED mostly lit, dark winks | stalled in the bootloader | two winks: held in recovery, so upload an image (§4.5). Three winks: an update is applying, so wait. One wink: the image check is not completing, so reflash |
| status LED single slow pulse per second | no valid firmware image | upload via recovery (§4.5). The NXS Pod holds in this state and needs no window |
| personality refuses a parameter value | outside the allowed set | the NXS Pod's `describe` lists allowed values per parameter |
| `describe` prints `Session:      held (calibration procedure)` or `held (firmware push)`, or `run upload` answers `… refused: a transfer session is live (an upload or firmware push holds the device); …` | a `run calibrate` or a firmware push holds the device until it ends. The boot-time gyro pass is not one of these. It runs for up to 15 s from the Click's first measurement after every power-up but yields to every command, so it never answers busy | wait it out, or end the procedure (Ctrl-C in `run calibrate` releases it). See §4.9 |
| unexpected behavior on a deployed NXS Pod | device-side fault visible only in its logs | subscribe to the log stream (§4.8): `yakut sub 8184:uavcan.diagnostic.record.1.1`, and lower `uavcan.diagnostic.severity` for more detail |
| node absent from `yakut monitor` | environment not loaded | export `CYPHAL_PATH`, `CYPHAL_ALLOW_UNREGULATED_FIXED_PORT_ID` and `UAVCAN__NODE__ID` in this shell (§3.4) |
| `the NXS Pod runs an image loaded into RAM whose name this host keeps no record of` from `run view` | over I²C the NXS Pod names a stored image alone, and the load that ran the image left no name this host reads | `nxs <nxs-pod> run view -p <personality>`, or `nxs <nxs-pod> run upload <name>`, whose image this host then names |
| no SI subject traffic while `run view` works | subject decimated or ID 0 | `run commission --show` for the ID, and `set decimation.<name>=1` |
| `nxs set: <name>: the value landed and the sampling stays stopped` | the set parked the sampling for a run parameter, and the NXS Pod refused its restart | `nxs <nxs-pod> set stream=1` |
| `<port>/<link>: <nxs-pod> does not answer at the link's aliases, and no link is held off while the port streams; nxs down <port>, then this command again` from `run firmware` | the port streams, and the NXS Pod's link does not answer | `nxs down <port>`, then the same `run firmware` |

### 6.9 Frame consumers

The lines of `nxssrc`, `nxs-camera`, `nxs.camera.frames` and `nxs ros2`.

| Symptom | Likely cause | Action |
|---|---|---|
| `nxs ros2 needs: <install line>, inside a sourced ROS 2 environment (source <setup file>)` | nxs not installed into the ROS environment's Python | source the setup file the line names and run its install line, `pipx inject` under pipx (§3.5) |
| `nxs ros2: <nxs-pod>: runs no personality — upload and run a personality first` | no personality loaded and running on that NXS Pod | `nxs compose`, or `nxs <nxs-pod> run upload <name>`, then relaunch |
| `nxs ros2: <nxs-pod>: no Click answers in its socket — see that the Click is installed and pushed down` | the NXS Pod's personality failed its probe, so it samples nothing | push the Click down in its socket. Under `nxsd`, where the bridge serves no other NXS Pod, it starts once the probe passes. Beside a running bridge, `sudo systemctl restart nxsd`. By hand, relaunch |
| `<nxs-pod>: <n> samples lost (seq <first> to <last>)`, several such lines in the `nxsd` journal of a Jetson for some seconds after both cameras of a port start or the light changes | the auto exposure of both cameras takes the I²C bus that the NXS Pod's samples need too | `sample_rate: 100` on the IMU's Click, or a fixed `gain` and `exposure` (§5.10) |
| an NXS Pod's topics stand still for about 3 s, again and again, and the `nxsd` journal names several hundred lost samples each time, `<nxs-pod>: <n> samples lost (seq <first> to <last>)` | a computer in the same ROS 2 network lost one of its addresses, such as its cable beside Wi-Fi. The middleware waits for that address, and the bridge with it | where no other computer needs the topics: `export ROS_LOCALHOST_ONLY=1`, `nxs install ros2`, then `sudo systemctl restart nxsd`. No other computer sees this host's topics from then on. On Humble export it in each shell that reads them too. Jazzy prints two warnings about the variable, and honors it |
| a camera at 30 fps comes at 60 a second, and `ros2 topic info -v` names two publishers of one node name | another host on the network publishes the same topic | a `ROS_DOMAIN_ID` of its own for each host, exported before `nxs install` and in each shell that reads the topics (§5.10) |
| `<path>: no capture file: nxs compose writes one per camera link` from `nxssrc` | the generation the host runs holds no capture file of the link | `nxs compose` |
| `<port>/<link>: no capture record: the link is not up` from `nxssrc`, with `nxs up <port>` under it | the link has no capture record: no `nxs up` brought it up, or a `down` parked it | `nxs up <port>` |
| `<port>/<link> is held by <holder>: stop it, then run this again` from `nxssrc` | another process holds the link's claim, and no frames socket of a starter stands beside it | end the holder, then start the pipeline again (§4.11) |
| `<port>/<link>: the store's claims are another user's: run the pipeline as the user who runs nxs` from `nxssrc` | the store's claims belong to the user who runs `nxs`, whose commands make its `run/` directory. Another user's pipeline opens the link itself, root's under `sudo` included | run the pipeline as that user |
| `<port>/<link>: the link's claim did not take (<error>)` from `nxssrc`, a camera node's start or `nxs-camera` | the pipeline opens more than 16 links itself, `No space left on device`. `No such file or directory` is a store whose `run/` directory no `nxs` command made yet. Otherwise the store refused the claim's file with the error named | open fewer links in one process, run `nxs up <port>` for a missing `run/`, or act on the named error |
| `<port>/<link>: <holder> holds the link's capture session` from `nxssrc` | another process holds the link's session, and no frames socket of a starter stands beside it | end the holder, then start the pipeline again (§4.11) |
| `<port>/<link>: <holder> (pid <pid>) holds the link's capture session alone` from `nxssrc`, `nxs.camera.frames` or a program on `nxs_frames_attach` | a lone consumer holds the link, so no owner serves it | end the holder. Where the declaration draws the link's camera node, `nxsd` then starts it. With `nxsd` stopped, `nxs-camera <port> <link>` starts it (§4.11) |
| `<port>/<link>: every seat of the link's frames is taken (<n>)` | every copy seat of the link is held | end a consumer of the link, then start the pipeline again |
| `<port>/<link>: every device seat of the link's frames is taken (<n>): take a copy seat, or end a consumer` | every device seat of the link is held, and a caps filter after `nxssrc` forces device memory | drop the caps filter for a copy seat, or end a consumer that holds a device seat |
| `<port>/<link>: every device seat of the link's frames is taken: a copy seat instead` from `nxssrc`, an info | every device seat of the link is held, and downstream takes a copy too | the pipeline runs on a copy seat. End a consumer that holds a device seat, then start the pipeline again for one |
| `<port>/<link>: the link's owner serves no device buffer: take a copy seat` | the owner's frame library shares no device buffer, as on a SiMa Modalix, and a caps filter forces device memory | drop the caps filter for a copy seat |
| `<port>/<link>: the link's owner serves no device buffer: a copy seat instead` from `nxssrc`, an info | the owner's frame library shares no device buffer, and downstream takes a copy too | none: the pipeline runs on a copy seat |
| `<port>/<link>: this process cannot take the owner's <kind> buffers (<why>): take a copy seat` | the consumer's process has no frame library loaded that takes the owner's device memory | drop the caps filter of device memory, or load the host's frame library before the attach |
| `<port>/<link>: the link's owner runs release <M.N>, which takes no consumer of release <a.b>` | the consumer and the link's owner come from releases of another MAJOR | run the consumer from the release the host runs |
| `<port>/<link>: the link's frames socket refuses this process` | the user is not in the store's group, `i2c` | `sudo usermod -aG i2c "$USER"`, then log in again |
| `<port>/<link>: the link's owner serves no frame now: waiting`, with no `frames again` line after it | the link is down or parked, or its owner does not start | `nxs describe <port>` |
| `<port>/<link>: the link's owner ended` | `nxsd` stopped, `nxs-camera` ended, or the declaration dropped the link | start `nxsd` or `nxs-camera`, then the consumer again |
| `<port>/<link>: the link's frames are <f>, not <g>: convert in the pipeline` from `nxssrc` | `format` names another format than the link's owner serves | drop `format`, and convert in the pipeline |
| `<port>/<link>: downstream holds both frames an attached seat may hold` from `nxssrc`, a warning | downstream held a device seat's two frames for 2 s, as a `queue` of device buffers before a sink that keeps its last sample | drop the element that holds frames, or set `enable-last-sample=false` on the sink |
| `<port>: <program> (pid <pid>) serves the port's cameras: nxs-camera starts none` from `nxs-camera` | `nxsd` holds the roots and starts the owners itself | attach the consumers to it, or end it first |
| `<port>: no composed generation holds the port's image` from `nxs-camera` | no `nxs compose` composed the port, or the generation a later `nxs compose` landed holds no image of it | `nxs compose`, then `nxs-camera <port>` |
| `<port>/<link>: downstream takes no <memory> buffer and no copy` from `nxssrc` | a caps filter forces a device memory the session does not serve, as `memory:NVMM` on a host without it | drop the caps filter, or name a memory the line lists (§4.11) |
| `<port>/<link>: the frame library's buffer holds no <format> image to hand on, and downstream takes no copy` from `nxssrc` | a caps filter forces device memory on a session whose buffers hold another image, as `rgb8` on a Jetson, or on a SiMa Modalix | `format=nv12` on a Jetson, else drop the caps filter |
| `<port>/<link>: downstream reads no video meta, and the frame's rows run past its pixels: put video/x-raw after nxssrc for a copy` from `nxssrc` | a `memory:DMABuf` downstream that lays the planes out by the caps alone | put `video/x-raw` after `nxssrc` |
| `<port>/<link>: a gap of <n> in the frames' numbers: downstream is slower than the link, or the capture did not hand those frames out` from `nxssrc`, a warning | downstream takes buffers slower than the link delivers frames, and the session hands on the newest frame. Or the capture numbered frames it never handed out, as a Jetson's frames cut short | a faster sink, or a lower rate for the link. A gap behind a sink that keeps up is the capture's, which the delivery count of `nxs up <port>` names (§5.1) |
| `<port>/<link>: downstream holds every frame of the session's depth` from `nxssrc`, a warning | the pipeline keeps every frame the session hands out in its own memory, and the stream waits for one to come back | free the buffers downstream, or put `video/x-raw` after `nxssrc` for a copy |
| `<port>/<link>: on this host a port's links start together, and the port already streams (<port>/<link>, <holder>, pid <pid>): …` from `nxssrc` or `nxs.camera.frames` | on a SiMa Modalix another session streams the same link. Or the delivery count or `nxs.camera.frames` streams the other link, and neither reads the start's ask | end the other session, then start the pipeline again (§4.11) |
| `<port>/<link>: the port's bus stayed held past the start's wait (the bus is held by another program)` from `nxssrc` or `nxs.camera.frames` | on a SiMa Modalix another program held the port's bus for the start's whole wait, 10 s | end the program that holds the bus, then start the pipeline again (§4.11) |
| `<port>/<link>: the port's bus did not lock (<reason>)` from `nxssrc` or `nxs.camera.frames` | on a SiMa Modalix the lock's file in the state store does not open, as where it is a link | remove what stands at `cam-i2c.lock` in the state store, then start the pipeline again (§4.11) |
| `<port>/<link>: the session takes no frame from the port's running output` from `nxssrc` | the port's output gave the session no frame after its one restart | `nxs up <port>`, then start the pipeline again |
| `<port>/<link>: the session did not open (the capture service restarted since the link was numbered, and nxs up <port> numbers it again)` from `nxssrc` | the capture service restarted after the link was numbered | `nxs up <port>`, then start the pipeline again |

Error codes served by the device (`CMD_ERROR`, `ERROR_CODE`) are enumerated in [Interface Description §13](../nxs-host-interface/).
