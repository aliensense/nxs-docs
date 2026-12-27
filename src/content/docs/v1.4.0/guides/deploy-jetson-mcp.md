---
title: NVIDIA Jetson deployment with an AI agent
sidebar:
  order: 14
slug: v1.4.0/guides/deploy-jetson-mcp
---

`nxs mcp` on your Jetson offers the actions of `nxs` to an AI agent as tools, over the Model Context Protocol (MCP). You end with a Claude Code session on your workstation that reaches the server over ssh and lists its tools.

## You need

* A Jetson set up with the [NVIDIA Jetson deployment guide](../deploy-jetson/), reachable over ssh.
* Claude Code on your workstation. Claude Desktop and any MCP client that launches a command take the same server, as the [MCP Tool Reference](../../reference/nxs-mcp/) shows.

## 1. Serve the tools on your Jetson

Add the MCP library to the `nxs` install:

```sh title="On your Jetson"
pipx inject aliensense-nxs 'mcp<3,>=2'
```

The offline bundle carries no MCP library. If you installed `nxs` from it, connect your Jetson to the network and run this line instead:

```sh title="On your Jetson"
~/.local/share/nxs/bin/pip install 'mcp<3,>=2'
```

```sh title="On your Jetson"
nxs mcp --doc-table
```

```
| Tool | Purpose | Arguments | Hardware effect | Refuses when |
|---|---|---|---|---|
| `compose` | realize the declaration: compile, record a generation where anything changed, activate it | dry_run?, rollback?, generation? | runs each owned port's schedules: the host's entries, the NXS Pods' firmware and images, the boot table. With dry_run, none: it prints each step | the declaration is out of tune, a declared NXS Pod does not answer, or no generation is kept to roll back to. A node the host lacks is refused with its install line |
…
```

The table shows what each tool touches on the hardware and when it refuses, and the agent reads it before it acts.

## 2. Register the server with Claude Code

Make an ssh key for the agent alone, and restrict it to `nxs mcp` on your Jetson, with no forwarding and no terminal:

```sh title="On your workstation"
ssh-keygen -t ed25519 -N '' -f ~/.ssh/nxs-mcp
```

```sh title="On your workstation"
printf 'command="$HOME/.local/bin/nxs mcp",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty %s\n' "$(cat ~/.ssh/nxs-mcp.pub)" | ssh <user>@<jetson> 'cat >> ~/.ssh/authorized_keys'
```

ssh asks for your Jetson password once to add the key. Register the server with Claude Code, then open a session:

```sh title="On your workstation"
claude mcp add nxs -- ssh -i ~/.ssh/nxs-mcp <user>@<jetson>
claude
```

In the session, ask the agent:

```
What nxs tools do you have?
```

```
9 tools: compose, up, down, describe, run, set, generate, install, personality.
```

Listing the tools starts the server and touches nothing else.

:::note[No tools listed, or `Connection closed`]
The server did not start, usually because ssh asked for a password or a key passphrase the agent cannot type. Run `ssh -i ~/.ssh/nxs-mcp <user>@<jetson>` by hand: it must start the server without a prompt and print nothing until you interrupt it.
:::

## Next steps

* Take your first box from the plug to a stream, from a chat: [Getting started with an AI agent](../unboxing-mcp/).
* See what each tool touches and when it refuses, with worked prompts, in the [MCP Tool Reference](../../reference/nxs-mcp/).
* Read the cause of a line `nxs` prints, and the command that follows it: [Troubleshooting](../../reference/nxs-integration-manual/#6-troubleshooting).
