---
title: NVIDIA Jetson deployment guide
sidebar:
  order: 4
slug: v1.3.0/guides/deploy-jetson
---

A Jetson Orin Nano developer kit, freshly flashed with JetPack 6.2.1 or JetPack 7.2.1, with nothing on its camera connectors. You end with `nxs`, the camera kernel package, ROS 2 and the assets installed, and a bus with a stable name on each camera connector. Run every command in a terminal on the Jetson, over ssh or on its desktop.

## You need

* A Jetson Orin Nano developer kit flashed with JetPack 6.2.1 or JetPack 7.2.1, with a terminal.
* A network connection for `pipx` and `nxs install`. Offline, take the bundle for your JetPack from the [release page](https://github.com/aliensense/nxs/releases/latest). It is `nxs-X.Y.Z-bundle-jetson-39.2.1.tar.gz` on JetPack 7.2.1 and `nxs-X.Y.Z-bundle-jetson-36.4.4.tar.gz` on JetPack 6.2.1.
* On JetPack 7.2.1, NVIDIA's camera hotfix package, a 4.5 MB download in step 3. An offline Jetson needs it fetched beforehand.

Step 3 depends on your JetPack, so read its release first:

```sh
cat /etc/nv_tegra_release
```

```
# R39 (release), REVISION: 2.1, GCID: 46758480, BOARD: generic, EABI: aarch64, DATE: Fri Aug  7 05:54:22 AM UTC 2026
…
```

`R39` with `REVISION: 2.1` is JetPack 7.2.1, and `uname -r` prints `6.8.12-1021-tegra` there. On JetPack 6.2.1 the first line reads `# R36 (release), REVISION: 4.4` and the kernel is `5.15.148-tegra`.

## 1. Install the host tool

A freshly flashed JetPack ships stale package lists, so refresh them and install `pipx`:

```sh
sudo apt update && sudo apt install -y pipx
```

Install the host tool:

```sh
pipx install --system-site-packages aliensense-nxs
```

```
  installed package aliensense-nxs X.Y.Z, installed using Python 3.12.3
  These apps are now globally available
    - nxs
    - nxsd
⚠️  Note: '/home/<user>/.local/bin' is not on your PATH environment variable.
    These apps will not be globally accessible until your PATH is updated. Run
    `pipx ensurepath` to automatically add it, or manually modify your PATH in
    your shell's config file (i.e. ~/.bashrc).
done! ✨ 🌟 ✨
```

`--system-site-packages` keeps Ubuntu's Python packages visible to `nxs`. `nxs install` later puts `nxs-camera` beside `nxs` in `~/.local/bin`. On JetPack 6.2.1 the first line names Python 3.10.12. The note about your `PATH` needs no step, since your next login adds `~/.local/bin`. Offline, the image has no `pipx`, so install from the bundle into a virtual environment and link its three commands:

```sh
tar -xzf nxs-X.Y.Z-bundle-jetson-39.2.1.tar.gz && python3 -m venv --system-site-packages ~/.local/share/nxs
~/.local/share/nxs/bin/pip install --no-index --find-links . ./aliensense_nxs-*-py3-none-manylinux_2_35_aarch64.whl
mkdir -p ~/.local/bin && ln -sf ~/.local/share/nxs/bin/nxs ~/.local/share/nxs/bin/nxsd ~/.local/share/nxs/bin/nxs-camera ~/.local/bin/
```

On JetPack 6.2.1, write `36.4.4` in place of `39.2.1` in the bundle's name. Over an earlier install, the same lines upgrade it in place, because `python3 -m venv` keeps the environment and pip replaces the tool.

Add yourself to the `i2c` group so `nxs` reaches the hardware without `sudo`:

```sh
sudo usermod -aG i2c "$USER"
```

Log out and back in so the group and `~/.local/bin` apply, then check the install:

```sh
nxs --version
```

```
nxs X.Y.Z (vX.Y.Z-0-g<sha>)
```

`nxs` runs from your `PATH`, and this guide writes its version as X.Y.Z. The bracket names the build: its tag, `0` commits past it, and `g` with the commit's abbreviated hash, 7 or more hex digits.

## 2. Install the nodes, the camera kernel package and ROS 2

:::note[Another host on your subnet]
Two hosts on one subnet read each other's `/nxs/cam0` topics, under the same names, unless each host has its own `ROS_DOMAIN_ID`. Export yours before `nxs install`, which records it for `nxsd`, and in each shell that reads the topics.
:::

`nxs install` asks for your password once, for `/opt/aliensense` and `apt`:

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
installed camera X.Y.Z
…
installed nxs-jetson 39.2.1+nxsX.Y.Z
fetching https://github.com/ros-infrastructure/ros-apt-source/releases/download/1.3.0/ros2-apt-source_1.3.0.noble_all.deb
installed ROS 2 jazzy
installed ros2 X.Y.Z, nxs_ros2 for jazzy
installed gstreamer X.Y.Z, nxssrc for GStreamer 1.24
nxsd.service: written and enabled, and nxsd restarted on this install
```

Each `installed <name> X.Y.Z` line is one node package, the `camera`, `personality` and `sensor` families first. The `nxs-jetson` line is the camera kernel package. Its version is your Jetson Linux release, `36.4.4` on JetPack 6.2.1, followed by the NXS release.

The `ros2` node's three lines come next. It adds the ROS project's apt repository and installs ROS 2 Jazzy from it, Humble on JetPack 6.2.1. Then it builds the camera node in it. A Jetson that has ROS 2 already prints its `ros2` line alone. The `gstreamer` node's line follows, `nxssrc` built against your GStreamer, 1.20 on JetPack 6.2.1. The last line means `nxs install` wrote and enabled the `nxsd` service and restarted `nxsd`.

Offline, run the install in the directory where you unpacked the bundle:

```sh
nxs install --from .
```

```
NXS Assets License

Copyright 2026 Aliensense. All rights reserved except as granted below.
…
OR THEIR USE.

Accept the license? [y/N] y
installed camera X.Y.Z
…
installed nxs-jetson 39.2.1+nxsX.Y.Z
fetching https://github.com/ros-infrastructure/ros-apt-source/releases/download/1.3.0/ros2-apt-source_1.3.0.noble_all.deb
nxs install: ros2-apt-source_1.3.0.noble_all.deb does not fetch: <error>
  - connect the host to the network, then nxs install
```

The license question comes first, as online, on a Jetson that has not accepted it. The nodes and the camera kernel package install from the bundle. The `ros2` node needs the network for ROS 2's packages, so the command ends on that line. The `gstreamer` node comes after it and is not installed. Once your Jetson is online, run the install again. It installs every node of the release, those two among them:

```sh
nxs install
```

On either JetPack, install `nvarguscamerasrc`, NVIDIA's GStreamer camera element that the flash leaves out, pinned to the build your Jetson booted:

```sh
sudo apt install -y nvidia-l4t-gstreamer="$(dpkg-query -W -f='${Version}' nvidia-l4t-core)"
```

Check the kernel package:

```sh
dpkg -s nxs-jetson | grep -E '^(Package|Version|Status)'
```

```
Package: nxs-jetson
Status: install ok installed
Version: 39.2.1+nxsX.Y.Z
```

`install ok installed` means the package is in place, its modules built for your release's kernel and no other. If you see `no camera kernel package for 6.8.12-1021-tegra`, your Jetson booted a kernel without the package, and `nxs host run install` installs it. If you see `assets 1.0.3 in nxs-assets-1.0.3.tar.gz, tool X.Y.Z`, the tarball belongs to another release. Pass the `nxs-assets-X.Y.Z.tar.gz` that matches your `nxs` version with `--from`.

:::note[Your own consumer of the frames]
To read the frames with your own program over libnxs, name the nodes you want and leave out `ros2`. For example, `nxs install jetson imx900 max96792a` installs no ROS 2. Your program then reads each link's frames through `nxs::cam::Frames(port, link)` from libnxs, as the [Integration & Operation Manual](../../reference/nxs-integration-manual/) describes.
:::

## 3. Install NVIDIA's camera hotfix (JetPack 7.2.1)

Skip this step on JetPack 6.2.1. On JetPack 7.2.1, download NVIDIA's Jetson Customer IQ tools package, which carries the camera hotfix, and check its SHA-256 digest:

```sh
curl -fsSLO https://developer.download.nvidia.com/embedded/L4T/r39_Release_v2.1/Jetson_customer_iq_migration_tools_r39.2.1_JP_7.2.1_GA.zip
echo "cc3ac3cebd833f3aac161d929b5f6aa13fa5726e30165ea46e2f3cd22775946a  Jetson_customer_iq_migration_tools_r39.2.1_JP_7.2.1_GA.zip" | sha256sum -c
```

```
Jetson_customer_iq_migration_tools_r39.2.1_JP_7.2.1_GA.zip: OK
```

`FAILED` in place of `OK` means a broken download, so delete the file and download it again. Unpack the package:

```sh
unzip -q Jetson_customer_iq_migration_tools_r39.2.1_JP_7.2.1_GA.zip
```

Keep a copy of the stock camera library outside the directories the library loader scans:

```sh
[ -e /var/backups/libnvscf.so.stock ] || sudo cp -a /usr/lib/aarch64-linux-gnu/nvidia/libnvscf.so /var/backups/libnvscf.so.stock
```

To remove the hotfix, copy `/var/backups/libnvscf.so.stock` back over `/usr/lib/aarch64-linux-gnu/nvidia/libnvscf.so` and run `sudo ldconfig`. Unpack the hotfix over the system, refresh the library cache and restart the capture daemon on the patched library:

```sh
sudo tar -xjf Jetson_customer_iq_migration_tools/camera_hotfix/camera_hotfix.tbz2 -C / --no-same-owner --no-overwrite-dir
sudo ldconfig
sudo systemctl restart nvargus-daemon
```

Check that the hotfix files are in place:

```sh
ls /usr/sbin/nvcfg2nito /var/nvidia/nvcam/settings/template.nito
```

```
/usr/sbin/nvcfg2nito  /var/nvidia/nvcam/settings/template.nito
```

The two paths tell you the hotfix is in place.

## 4. Start the camera buses

On a Jetson that ran release 1.2.0, `/etc/aliensense/suite.yaml` holds that release's declaration. Every command that loads it refuses it, so draw it in this release's form first:

```sh
nxs generate --draw
```

```
/etc/aliensense/suite.yaml: written again from the rig, as nxs generate writes a new one: /etc/aliensense/suite.yaml.before-draw keeps the parameters the earlier file pinned
```

The line means `nxs` wrote the file again from what answers on your rig, with its topics drawn. Its first key, `nxs`, names this release. The file as it was stays beside it as `suite.yaml.before-draw`. Read it for a value you pinned, and set that value in the new file. A fresh Jetson has no declaration, so it skips this command.

`nxs compose` installs the boot entry that starts the camera buses and asks for your password once per root step. `nxsd` publishes your topics at boot, each camera node in the ROS 2 environment `nxs install` recorded:

```sh
nxs compose
```

```
declaration directory /etc/aliensense
host: /boot/extlinux/extlinux.conf holds another boot table than the generation's
host: camera bus mux installed under aliensense_gen (FDT /boot/dtb/kernel_tegra234-p3768-0000+p3767-0005-nv-super.dtb)
host: reboot needed
```

The declaration directory, `/etc/aliensense`, belongs to the `i2c` group, so you write your declaration there without `sudo`. For tab completion in zsh, add `autoload -U compinit && compinit` and then `source /etc/bash_completion.d/nxs` to your `~/.zshrc`. `aliensense_gen` is now the default boot entry, and your stock entry stays beside it in `/boot/extlinux/extlinux.conf`. The buses exist once `aliensense_gen` boots, so reboot:

```sh
sudo reboot
```

With its cameras and their topics declared, a Jetson with one NXS Hub and two cameras publishes them about a minute after `nxsd` starts. In that minute `nxsd` brings the port up, counts its frames, then starts each camera node.

:::note[The boot entry names no FDT]
If `nxs compose` stops with `host: the boot entry names no FDT and …`, name your module's device tree, one of those the line lists, with `nxs compose --fdt <dtb>`.
:::

:::note[The boot entry booted without its overlays]
If `nxs compose` stops with `host: the boot entry aliensense_gen booted without its overlays` after the reboot, the entry's device tree is most often not your module's. Name your module's tree with `nxs compose --fdt <dtb>`, then reboot again.
:::

:::note[No terminal for sudo]
If you see `jetson-boot needs root, and no terminal can ask`, run `nxs compose` in a terminal, where sudo can ask for your password. The line under it is the one command that writes the boot entry as root.
:::

## 5. Give your Jetson a time source

After the reboot, log in again and check that the clock follows a time server:

```sh
timedatectl show --property=NTPSynchronized --value
```

```
yes
```

`yes` means the clock follows a time server, so skip to step 6. `no` means it follows none, as over the USB cable or on a closed network, so install chrony, a time service:

```sh
sudo apt install -y chrony
```

:::note[Offline]
Give the image's own time service the server instead: `sudo mkdir -p /etc/systemd/timesyncd.conf.d && printf '[Time]\nNTP=192.168.55.100\n' | sudo tee /etc/systemd/timesyncd.conf.d/nxs.conf && sudo systemctl restart systemd-timesyncd`. After a minute the check above prints `yes`, so skip to step 6.
:::

Name the server, your laptop at its USB address `192.168.55.100`, or on a network your gateway, the address `ip route` prints after `default via`:

```sh
echo "server 192.168.55.100 iburst" | sudo tee /etc/chrony/sources.d/nxs.sources
sudo chronyc reload sources
```

```
server 192.168.55.100 iburst
200 OK
```

`200 OK` means chrony took the source. Wait a minute, then check that the clock follows the server:

```sh
chronyc sources
timedatectl show --property=NTPSynchronized --value
```

```
MS Name/IP address         Stratum Poll Reach LastRx Last sample
===============================================================================
^* 192.168.55.100                3   6    17    21   +312us[ +498us] +/-   18ms
yes
```

`^*` marks the server chrony follows, and `yes` means the system clock follows it.

:::note[The server never answers]
If `chronyc sources` shows `^?` and `Reach` stays at `0`, nothing serves time at that address. A Linux laptop serves it with chrony: add `allow 192.168.55.0/24` and `local stratum 10` to its `/etc/chrony/chrony.conf`, then run `sudo systemctl restart chrony` there.
:::

## 6. Check the setup

With nothing connected and no declaration yet, `nxs describe` names the missing declaration:

```sh
nxs describe
```

```
declaration: OUT OF TUNE (1 finding(s))
  ! no declaration at /etc/aliensense/suite.yaml
```

This finding stands until you declare a rig, and the command exits 1. Check that both camera buses have their names:

```sh
ls /dev/i2c-cam*
```

```
/dev/i2c-cam0  /dev/i2c-cam1
```

The two names are your ports, `cam0` and `cam1`. A declared camera later takes one more reboot, and NXS Pods without a camera take none.

:::note[No camera bus is booted]
If `ls /dev/i2c-cam*` finds no bus, your Jetson has not booted the entry from step 4. Run `nxs compose`, and reboot when it prints `host: reboot needed`.
:::

## Next steps

* Choose your first rig: [Choosing a host and a rig](../getting-started/).
* Connect your first box to the NXS Hub and get a stream: [Getting started with the NXS Pod](../unboxing/).
* Give an AI agent the `nxs` tools on your Jetson: [NVIDIA Jetson deployment with an AI agent](../deploy-jetson-mcp/).
