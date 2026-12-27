---
title: NVIDIA Jetson deployment guide
sidebar:
  order: 4
slug: v1.4.0/guides/deploy-jetson
---

A Jetson Orin Nano developer kit, freshly flashed with JetPack 7.2.1, with nothing on its camera connectors. You end with `nxs`, the camera kernel package, ROS 2 and the assets installed, and a bus with a stable name on each camera connector. Run every command in a terminal on the Jetson, over ssh or on its desktop.

## You need

* A Jetson Orin Nano developer kit flashed with JetPack 7.2.1, with a terminal. NVIDIA's [JetPack page](https://developer.nvidia.com/embedded/jetpack) shows how to flash it.
* A network connection for `pipx` and `nxs install`. Offline, take the bundle `nxs-X.Y.Z-bundle-jetson-39.2.1.tar.gz` from the [release page](https://github.com/aliensense/nxs/releases/latest). X.Y.Z stands for the release's version wherever this guide writes it, so write yours in a command.
* NVIDIA's camera hotfix package, a 4.5 MB download in step 3. An offline Jetson needs it fetched beforehand.

Check first that your Jetson runs JetPack 7.2.1:

```sh
cat /etc/nv_tegra_release
```

```
# R39 (release), REVISION: 2.1, GCID: 46758480, BOARD: generic, EABI: aarch64, DATE: Fri Aug  7 05:54:22 AM UTC 2026
…
```

`R39` with `REVISION: 2.1` is JetPack 7.2.1, and `uname -r` prints `6.8.12-1021-tegra` there. A line that begins with `# R36` is JetPack 6, which this release does not support. Flash JetPack 7.2.1 before step 1.

## 1. Install the host tool

A freshly flashed JetPack ships stale package lists, so refresh them and install `pipx`:

```sh
sudo apt update && sudo apt install -y pipx
```

Install the host tool:

```sh
pipx install --force --system-site-packages --pip-args=--upgrade aliensense-nxs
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

Over an earlier install, the line puts the newest release in its place, whether you installed it with pipx or with `pip install --user`.

`--system-site-packages` keeps Ubuntu's Python packages visible to `nxs`. `nxs install` later puts `nxs-camera` beside `nxs` in `~/.local/bin`. The note about your `PATH` needs no step, since your next login adds `~/.local/bin`. Offline, the image has no `pipx`, so install from the bundle into a virtual environment and link its three commands:

```sh
tar -xzf nxs-X.Y.Z-bundle-jetson-39.2.1.tar.gz && python3 -m venv --system-site-packages ~/.local/share/nxs
~/.local/share/nxs/bin/pip install --upgrade --no-index --find-links . ./aliensense_nxs-*-py3-none-manylinux_2_35_aarch64.whl
mkdir -p ~/.local/bin && ln -sf ~/.local/share/nxs/bin/nxs ~/.local/share/nxs/bin/nxsd ~/.local/share/nxs/bin/nxs-camera ~/.local/bin/
```

Over an earlier install, the same lines upgrade it in place, because `python3 -m venv` keeps the environment and pip's `--upgrade` replaces the tool.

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

`nxs` runs from your `PATH`. The bracket names the build: its tag, `0` commits past it, and `g` with the commit's abbreviated hash, 7 or more hex digits.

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
installing <n> wheels
installed camera X.Y.Z
…
installed nxs-jetson 39.2.1+nxsX.Y.Z-4
fetching https://github.com/ros-infrastructure/ros-apt-source/releases/download/1.3.0/ros2-apt-source_1.3.0.noble_all.deb
installed ROS 2 jazzy
building nxs_ros2
installed ros2 X.Y.Z, nxs_ros2 for jazzy
building nxssrc
installed gstreamer X.Y.Z, nxssrc for GStreamer 1.24
nxsd.service: written and enabled, and nxsd restarted on this install
```

The `installing <n> wheels` line starts the node packages' step, which takes a minute. Each `installed <name> X.Y.Z` line is one node package, the `camera`, `personality` and `sensor` families first. The `nxs-jetson` line is the camera kernel package. Its version is your Jetson Linux release, `39.2.1`, followed by the NXS release and the package's build, `-1`.

The `ros2` node's four lines come next. It adds the ROS project's apt repository and installs ROS 2 Jazzy from it. Then it builds the camera node in it, from `building nxs_ros2` on. A Jetson that has ROS 2 already prints those two build lines alone. The `gstreamer` node's two lines follow, `nxssrc` built against your GStreamer. The last line means `nxs install` wrote and enabled the `nxsd` service and restarted `nxsd`.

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
installing <n> wheels
installed camera X.Y.Z
…
installed nxs-jetson 39.2.1+nxsX.Y.Z-4
fetching https://github.com/ros-infrastructure/ros-apt-source/releases/download/1.3.0/ros2-apt-source_1.3.0.noble_all.deb
nxs install: ros2-apt-source_1.3.0.noble_all.deb does not fetch: <error>
  - connect the host to the network, then nxs install
```

The license question comes first, as online, on a Jetson that has not accepted it. The nodes and the camera kernel package install from the bundle. The `ros2` node needs the network for ROS 2's packages, so the command ends on that line. The `gstreamer` node comes after it and is not installed. Once your Jetson is online, run the install again. It installs every node of the release, those two among them:

```sh
nxs install
```

On either JetPack, install `nvarguscamerasrc`, NVIDIA's GStreamer camera element that the flash leaves out. `nxs` counts your Jetson's cameras with it. The line pins it to the build your Jetson booted:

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
Version: 39.2.1+nxsX.Y.Z-4
```

`install ok installed` means the package is in place, its modules built for your release's kernel and no other. If you see `no camera kernel package for 6.8.12-1021-tegra`, your Jetson booted a kernel without the package, and `nxs host run install` installs it. A line such as `assets 1.0.3 in nxs-assets-1.0.3.tar.gz, tool X.Y.Z` means the tarball belongs to another release, 1.0.3 here. Pass the `nxs-assets-X.Y.Z.tar.gz` that matches your `nxs` version with `--from`.

:::note[Your own consumer of the frames]
To read the frames with your own program over libnxs, name the nodes you want and leave out `ros2`. For example, `nxs install jetson imx900 max96792a` installs no ROS 2. Your program then reads each link's frames through `nxs::cam::Frames(port, link)` from libnxs, as the [Integration & Operation Manual](../../reference/nxs-integration-manual/) describes.
:::

## 3. Install NVIDIA's camera hotfix

Download NVIDIA's Jetson Customer IQ tools package, which carries the camera hotfix, and check its SHA-256 digest:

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

Check that the camera library is still NVIDIA's own file. The command prints nothing then:

```sh
dpkg -V nvidia-l4t-camera | grep libnvscf.so
```

If it prints a line, a hotfix is in place already, so make no copy of it and skip the next command. Otherwise keep a copy outside the directories the library loader scans:

```sh
[ -e /var/backups/libnvscf.so.stock ] || sudo cp -a /usr/lib/aarch64-linux-gnu/nvidia/libnvscf.so /var/backups/libnvscf.so.stock
```

Unpack the hotfix over the system, refresh the library cache and restart the capture daemon on the patched library:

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

Now hold NVIDIA's packages at this release. An ordinary `sudo apt upgrade` would move your Jetson to a later Jetson Linux, which this release of `nxs` does not serve:

```sh
sudo apt-mark hold $(dpkg-query -W -f='${db:Status-Abbrev} ${Package}\n' 'nvidia-l4t-*' | awk '$1=="ii"{print $2}')
```

```
…
nvidia-l4t-x11 set on hold.
nvidia-l4t-xwayland set on hold.
```

Each line is one package that an upgrade now leaves alone. If you install another package of NVIDIA's later, run the line again. `sudo apt-mark unhold $(apt-mark showhold | grep '^nvidia-l4t-')` lets them go again.

:::note[Removing the hotfix]
Copy `/var/backups/libnvscf.so.stock` back over `/usr/lib/aarch64-linux-gnu/nvidia/libnvscf.so` and run `sudo ldconfig`. The check above then prints nothing. If it still prints a line, your copy is the hotfix's own. Install the package again, which puts back every file of it that the hotfix replaced:

```sh
sudo apt install --reinstall nvidia-l4t-camera="$(dpkg-query -W -f='${Version}' nvidia-l4t-core)"
```
:::

## 4. Start the camera buses

A Jetson that ran an earlier release, and was not flashed since, skips this step. Follow the update in §3.7 of the [Integration & Operation Manual](../../reference/nxs-integration-manual/#37-update-from-an-earlier-release) there instead. After a flash, run this step before you copy your earlier declaration back. The update brings your declaration to this release and pushes the release's firmware to your NXS Pods.

`nxs compose` installs the boot entry that starts the camera buses, and it needs no declaration for that. It asks for your password once per root step, and exits 3 where a reboot is due. `nxsd` publishes your topics at boot, each camera node in the ROS 2 environment `nxs install` recorded:

```sh
nxs compose
```

```
declaration directory /etc/aliensense
host: /boot/extlinux/extlinux.conf holds another boot table than the generation's
host: camera bus mux installed under aliensense_gen (FDT /boot/dtb/kernel_tegra234-p3768-0000+p3767-0005-nv-super.dtb)
host: reboot needed
```

The declaration directory, `/etc/aliensense`, belongs to the `i2c` group, so you write your declaration there without `sudo`. `aliensense_gen` is now the default boot entry, and your stock entry stays beside it in `/boot/extlinux/extlinux.conf`. The buses exist once `aliensense_gen` boots, so reboot:

```sh
sudo reboot
```

With its cameras and their topics declared, a Jetson with one NXS Hub and two cameras publishes them about a minute after `nxsd` starts. In that minute `nxsd` brings the port up, counts its frames, then starts each camera node.

:::note[Tab completion in zsh]
Add `autoload -U compinit && compinit` and then `source /etc/bash_completion.d/nxs` to your `~/.zshrc`.
:::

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

Name the server. On a network it is your gateway, the address `ip route` prints after `default via`. Over the USB cable it is your laptop at `192.168.55.100`. Your laptop has to serve time first, as the note at the end of this step shows:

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

## 7. Switch your Jetson off and on

With a rig connected, park its ports, which ends each camera in order:

```sh
nxs down
```

Then pull the power lead of every NXS Hub on your Jetson, and shut your Jetson down after it:

```sh
sudo poweroff
```

To start again, power your Jetson first and connect each NXS Hub's power lead once it has started. An NXS Hub that has power while its host has none can feed current into the host's inputs. `nxsd` then brings the ports up on its own. If `nxs describe` shows a port down after half a minute, run `nxs up` with the port's name, such as `nxs up cam1`.

A restart with `sudo reboot` is safe with the NXS Hub powered. Only switching your Jetson off needs every NXS Hub off first.

## Next steps

* Choose your first rig: [Choosing a host and a rig](../getting-started/).
* Connect your first box to the NXS Hub and get a stream: [Getting started with the NXS Pod](../unboxing/).
* Give an AI agent the `nxs` tools on your Jetson: [MCP Tool Reference](../../reference/nxs-mcp/).
* Read the cause of a line `nxs` prints, and the command that follows it: [Troubleshooting](../../reference/nxs-integration-manual/#6-troubleshooting).
