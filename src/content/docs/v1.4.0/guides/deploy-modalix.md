---
title: SiMa.ai Modalix deployment guide
sidebar:
  order: 5
slug: v1.4.0/guides/deploy-modalix
---

A SiMa.ai Modalix developer kit on SiMa's eLxr image of release 2.1.3. You end with `nxs`, the camera kernel package, ROS 2 and the assets, and a bus with a stable name on each camera connector. Run every command in a terminal on the Modalix, over ssh as the user `sima`.

## You need

* A SiMa.ai Modalix developer kit flashed with SiMa's eLxr image of release 2.1.3, on the network.
* A network connection for the downloads of the tool, the kernel package, ROS 2 and the assets. Offline, take the bundle for your SiMa release from the [release page](https://github.com/aliensense/nxs/releases/latest), `nxs-X.Y.Z-bundle-modalix-2.1.3.tar.gz`. X.Y.Z stands for the release's version wherever this guide writes it, so write yours in a command.
* U-Boot's console on the SoM's USB-C port at 115200 baud, on an image without the boot slots `/boot/boot-0` and `/boot/boot-1`.

The camera kernel package is built for one kernel, so read your machine, its kernel and SiMa's release first:

```sh
tr -d '\0' < /proc/device-tree/model; echo
uname -r
dpkg-query -W simaai-palette-modalix
```

```
SiMa.ai Modalix SoM Board
6.18.3-modalix
simaai-palette-modalix	2.1.3
```

`6.18.3-modalix` is the kernel of SiMa's release 2.1.3, which `simaai-palette-modalix 2.1.3` names. The tool needs glibc 2.35 or later and Python 3.10 or later:

```sh
ldd --version | head -1
python3 --version
```

```
ldd (Debian GLIBC 2.36-9+deb12u14) 2.36
Python 3.11.2
```

## 1. Install the host tool

eLxr's package repository carries no `pipx`, so install `nxs` into a virtual environment of yours. The `--system-site-packages` flag keeps the system's GStreamer bindings and numpy visible to the camera nodes:

```sh
sudo apt update && sudo apt install -y python3-venv python3-numpy device-tree-compiler i2c-tools v4l-utils
python3 -m venv --system-site-packages ~/.local/share/nxs
~/.local/share/nxs/bin/pip install --upgrade "aliensense-nxs[cyphal]"
mkdir -p ~/.local/bin && ln -sf ~/.local/share/nxs/bin/nxs ~/.local/share/nxs/bin/nxsd ~/.local/share/nxs/bin/nxs-camera ~/.local/bin/
sudo usermod -aG i2c,video "$USER"
```

The link `nxs-camera` leads nowhere until step 2 installs its command.

Offline, install the tool from the bundle in place of the `python3 -m venv` and `pip install` lines. The bundle carries no apt package, so run the `apt` line while your Modalix has a network. The `ln` and `usermod` lines stand for both installs. In the directory where you keep the bundle, unpack it and install from it:

```sh
tar -xzf nxs-X.Y.Z-bundle-modalix-2.1.3.tar.gz && python3 -m venv --system-site-packages ~/.local/share/nxs
~/.local/share/nxs/bin/pip install --upgrade --no-index --find-links . ./aliensense_nxs-*-py3-none-manylinux_2_35_aarch64.whl
```

Over an earlier install, the same lines upgrade it in place, because `python3 -m venv` keeps the environment and pip's `--upgrade` replaces the tool.

The image has no `~/.profile`, so your login shell's path lacks `~/.local/bin`. Add it to your `~/.bash_profile`. SiMa's ROS 2 installer writes that file as root, so the line goes through `sudo`:

```sh
echo 'export PATH="$HOME/.local/bin:$PATH"' | sudo tee -a ~/.bash_profile > /dev/null
```

Log out and back in for the path and the `i2c` and `video` groups to apply. Then check that your shell finds `nxs`:

```sh
command -v nxs
```

```
/home/sima/.local/bin/nxs
```

Check the version it runs:

```sh
nxs --version
```

```
nxs X.Y.Z (vX.Y.Z-0-g<sha>)
```

The bracket names the build: its tag, `0` commits past it, and `g` with the commit's abbreviated hash, 7 or more hex digits.

## 2. Install the nodes, the camera kernel package and ROS 2

:::note[Another host on your subnet]
Two hosts on one subnet read each other's `/nxs/cam0` topics, under the same names, unless each host has its own `ROS_DOMAIN_ID`. Export yours before `nxs install`, which records it for `nxsd`, and in each shell that reads the topics.
:::

`nxs install` asks for your password once, for `/opt/aliensense` and for `apt`:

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
…
installed the assets X.Y.Z under /opt/aliensense
fetching https://github.com/aliensense/nxs-modalix/releases/download/2.1.3+nxsX.Y.Z/nxs-modalix_2.1.3_arm64.deb
…
installed nxs-modalix 2.1.3+nxsX.Y.Z-4
/etc/systemd/logind.conf.d/nxs-modalix.conf: logind takes it at the next boot
  - sudo reboot
6.18.3-modalix runs SiMa's build, without the receiver's fixes of the camera kernel package's build in /boot/boot-1
  - sudo reboot
…
installed ROS 2 jazzy
building nxs_ros2
installed ros2 X.Y.Z, nxs_ros2 for jazzy
ros2: the camera node is built without foxglove_msgs, foxglove_bridge: no image_raw/h264 topic and no Foxglove launch on this host
REBOOT NEEDED
building nxssrc
installed gstreamer X.Y.Z, nxssrc for GStreamer 1.22
nxsd.service: written and enabled, and nxsd restarted on this install
```

The lines after the fetch are apt's and the package's own. Two files under `/etc` get `==> Using current old file as you requested.` there. Both are files `nxs install` wrote itself, and they stay.

The package puts its kernel into the boot slot your Modalix did not boot from, slot 1 here, and SiMa's stays in slot 0. Its version ends in a build revision, `-4` here. The `logind` line names a file that keeps the camera nodes' shared memory past your last logout. The `runs SiMa's build` line and the `sudo reboot` under it mean SiMa's kernel still runs. U-Boot boots the package's slot from the next boot.

The `ros2` node's lines come next. It runs SiMa's installer, `sima-cli install tools/ros2`, which puts ROS 2 Jazzy under `/usr/local/ros2`. The installer prints its own lines and adds the line that sources ROS 2 to your `~/.bash_profile`. The node then builds the camera node in it, and `building nxs_ros2` says the build has started. The `ros2:` line says SiMa's ROS 2 lacks the Foxglove packages, so this host publishes no `image_raw/h264` topic.

`REBOOT NEEDED` repeats that the package's kernel and the `logind` file wait for the next boot. The `gstreamer` node's two lines follow, `nxssrc` built against your GStreamer. The last line means `nxs install` wrote and enabled the `nxsd` service and restarted `nxsd`.

Offline, run the install in the directory where you unpacked the bundle:

```sh
nxs install --from .
```

```
…
installed the assets X.Y.Z under /opt/aliensense
…
installed nxs-modalix 2.1.3+nxsX.Y.Z-4
/etc/systemd/logind.conf.d/nxs-modalix.conf: logind takes it at the next boot
  - sudo reboot
6.18.3-modalix runs SiMa's build, without the receiver's fixes of the camera kernel package's build in /boot/boot-1
  - sudo reboot
…
```

The nodes, the assets and the camera kernel package install from the bundle. The `ros2` node runs SiMa's installer, which needs the network, so the command ends on the `ros2` node's line. The `gstreamer` node comes after it and is not installed. Its build installs the packages it lacks with apt, which needs the network too. Once your Modalix is online, run the install again. It installs every node of the release, those two among them:

```sh
nxs install
```

Check the package:

```sh
dpkg -s nxs-modalix | grep -E '^(Package|Version|Status)'
```

```
Package: nxs-modalix
Status: install ok installed
Version: 2.1.3+nxsX.Y.Z-4
```

`install ok installed` means the package is in place. Reboot into its kernel:

```sh
sudo reboot
```

Log in again and check that the package's kernel runs, which `nxs-modalix@sima-2.1.3` shows:

```sh
cat /proc/version
```

```
Linux version 6.18.3-modalix (nxs-modalix@sima-2.1.3) (gcc (Debian 12.2.0-14+deb12u1) 12.2.0, GNU ld (GNU Binutils for Debian) 2.40) #1 SMP PREEMPT 2026-09-22 12:10:32 UTC
```

:::note[A Modalix that ran an earlier release]
Until step 3's `nxs compose`, the boot's `nxsd` runs the earlier release's generation. Its port stays down, and its journal repeats `the owner's store answered … with another image than build …`. `nxs compose` brings the port up.
:::

:::note[SiMa's kernel runs]
If `nxs compose` stops with `6.18.3-modalix runs SiMa's build`, your Modalix booted slot 0. The line under it names the next step: `sudo reboot` where U-Boot already boots the package's slot, else the slot's install and the reboot.
:::

:::note[Going back to SiMa's kernel]
`sudo apt remove nxs-modalix` puts SiMa's kernel back into the package's slot and makes U-Boot boot the other. Reboot afterwards.
:::

List the rig profiles the assets carry, one for each rig guide:

```sh
ls /opt/aliensense/profiles
```

```
bare-head.yaml  mono-pod.yaml  one-hub-two-pods.yaml  pod-with-click.yaml  two-hubs-four-cameras.yaml
```

## 3. Start the camera buses

A Modalix that ran an earlier release, and was not flashed since, skips this step. Follow the update in §3.7 of the [Integration & Operation Manual](../../reference/nxs-integration-manual/#37-update-from-an-earlier-release) there instead. After a flash, run this step before you copy your earlier declaration back. The update brings your declaration to this release and pushes the release's firmware to your NXS Pods.

`nxs compose` asks for your password once per root step. `nxsd` runs each camera node in the ROS 2 environment `nxs install` recorded:

```sh
nxs compose
```

```
declaration directory /etc/aliensense
host: /boot/boot-0/nxs-cam-buses.dtbo, /boot/boot-1/nxs-cam-buses.dtbo, /boot/uboot.env hold another boot table than the generation's
host: nxs-cam-buses.dtbo into /boot/boot-0 and /boot/boot-1
host: U-Boot's dtbos: … nxs-cam-buses.dtbo (nxs-cam-buses.dtbo stands in for …-carrier-som.dtbo: it connects the camera mux and power-down lines, and declares no camera)
host: reboot needed
```

On the developer kit, the bus overlay takes the place of the carrier's own camera overlay in `dtbos`, as the bracket says. The last line means the camera buses exist only once the overlay has booted, so reboot:

```sh
sudo reboot
```

:::note[U-Boot's environment is not writable]
On an image without the boot slots `/boot/boot-0` and `/boot/boot-1`, `nxs compose` cannot write `dtbos` itself. It prints `host: this image saves no U-Boot environment, so its boot script has to name nxs-cam-buses.dtbo`. The line under it starts `host:   - at U-Boot's prompt:`, and `host: reboot needed` ends the output. Stop U-Boot's countdown on the console with any key. Then write the command from that line, from `env set` to `boot`.
:::

Log in again and check the camera buses, whose names are your connectors `cam0` and `cam1`:

```sh
ls /dev/i2c-cam*
```

```
/dev/i2c-cam0  /dev/i2c-cam1
```

## 4. Give your Modalix a time source

A viewer on your laptop plots each stamp against its own clock, so check whether the Modalix clock follows a time server:

```sh
timedatectl show --property=NTPSynchronized --value
```

```
yes
```

`yes` means the clock follows a time server, so skip to step 5. `no` means the clock follows no server, as on a closed network. Give it a server on that network with chrony:

```sh
sudo apt install -y chrony
```

Name the server, your gateway, at the address `ip route` prints after `default via`:

```sh
echo "server <gateway address> iburst" | sudo tee /etc/chrony/sources.d/nxs.sources
sudo chronyc reload sources
```

```
server <gateway address> iburst
200 OK
```

`200 OK` means chrony took the source. Wait a minute and run the check at the top of this step again, which prints `yes`.

## 5. Check the setup

With no declaration yet, `nxs describe` names the missing declaration:

```sh
nxs describe
```

```
declaration: OUT OF TUNE (1 finding(s))
  ! no declaration at /etc/aliensense/suite.yaml
```

This finding stands until you declare a rig, and the command exits 1.

## 6. Switch your Modalix off and on

With a rig connected, park its ports, which ends each camera in order:

```sh
nxs down
```

Then pull the power lead of every NXS Hub on your Modalix, and shut your Modalix down after it:

```sh
sudo poweroff
```

To start again, power your Modalix first and connect each NXS Hub's power lead once it has started. An NXS Hub that has power while its host has none can feed current into the host's inputs. `nxsd` then brings the ports up on its own. If `nxs describe` shows a port down after half a minute, run `nxs up` with the port's name, such as `nxs up cam1`.

A restart with `sudo reboot` is safe with the NXS Hub powered. Only switching your Modalix off needs every NXS Hub off first.

## Next steps

* Choose your first rig: [Choosing a host and a rig](../getting-started/).
* Connect your first NXS Pod to the NXS Hub: [Getting started with the NXS Pod](../unboxing/).
* Read the cause of a line `nxs` prints, and the command that follows it: [Troubleshooting](../../reference/nxs-integration-manual/#6-troubleshooting).
