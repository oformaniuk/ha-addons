# Pi Coding Agent

Pi runs in a persistent terminal in the Home Assistant sidebar, with read/write access to `/homeassistant`. Disconnecting from the browser does not stop the `dtach` session. Pi and its tools can execute commands and change Home Assistant files; use only trusted prompts and extensions. The add-on has Home Assistant and Supervisor API access. It is not a security sandbox for your configuration or credentials.

## Getting started

Open **Pi** from the sidebar and use `/login` to authenticate, or configure a provider API key in **Environment variables** and restart the add-on. Pi supports `/settings`, `/model`, and `/resume`; see [Pi documentation](https://pi.dev). Credentials and sessions persist in `/data/.pi/agent`. Credentials are excluded from add-on backups; log in again after restoring a backup.

Set **UI mode** to `shell` for a persistent shell in `/homeassistant`; run `pi` there to start Pi manually. Saving configuration and restarting ends running terminal sessions. Pi stores conversation history so it can be resumed.

## Configuration

In the add-on configuration form:

- **Pi settings**: add one top-level `settings.json` key per entry. The value is a JSON literal, not plain text: use `"anthropic"` for a string, `true` for a boolean, `3` for a number, or `{"enabled":false}` for an object. Settings such as `defaultProvider`, `defaultModel`, `theme`, and `compaction` are supported. Do not use `packages` here; use the package list instead. Duplicate names and invalid JSON prevent startup without replacing the previous settings.
- **Pi extension packages**: add one Pi package source per entry, for example `npm:@example/pi-tools` or `git:github.com/example/pi-tools@v1`. Pi installs missing packages at startup and retries failures on the next start or `/reload`. Package sources can also be local paths (relative to `/data/.pi/agent`). Removing a list entry stops loading that add-on-managed package, but does not delete its downloaded files. Packages execute code with the add-on's permissions; install only packages you trust.
- **npm command-line dependencies**: add npm package names or pinned versions such as `@tobilu/qmd` or `@tobilu/qmd@1.0.0`. These install at startup under `/data/.npm-global` and their executables are on Pi's PATH. Install failures are logged and retried on restart. Removed packages are not automatically uninstalled. npm installation scripts execute with add-on privileges; only install trusted packages. Some packages require native dependencies or architectures not provided by this image.
- **Discover Home Assistant MCP servers**: when enabled, checks the Supervisor for the official `mcp_server` integration and running `ha_mcp` / `ha_mcp_dev` add-ons. Discovery is best-effort, happens on startup, and requires the Supervisor API. The official server uses `homeassistant.local:8123` and may require OAuth sign-in via `/mcp`; HA-MCP discovery reads its private path from its add-on options or logs, and uses `homeassistant.local` for host-networked servers. If that hostname is not reachable, the secret path cannot be found, or HA-MCP is installed as an in-process integration, configure the server manually. Restart after starting or changing an MCP server.
- **MCP servers**: add a name and a JSON configuration object per server (for example `{"url":"https://example.com/mcp"}` or `{"command":"node","args":["/path/server.js"]}`). Full Pi MCP options are supported. Explicit entries override discovered servers with the same name (`ha_official` or `ha_mcp`); unmanaged entries in `mcp.json` remain intact. Removing an add-on-managed entry removes it on restart. Use environment references such as `${MY_TOKEN}` in headers rather than embedding secrets. Discovered HA-MCP URLs contain a secret: `mcp.json` and `mcp-auth.json` are excluded from backups, so configure or sign in again after restore. Pi's `/mcp` command shows connection status.
- **Environment variables**: add name/value entries for provider keys (for example `ANTHROPIC_API_KEY`). Protected system variables cannot be overridden. Values are stored in add-on options and in `/data/.env_vars`; avoid sharing these files.
- **Enable SSH access** and **SSH public key** enable optional key-only direct access. Enter one public key and map container port `2222/tcp` to a host port in the add-on's Network settings. Connect with `ssh -t -p <host-port> root@<home-assistant-host>`. SSH always attaches to the same persistent Pi session as the sidebar in `tui` mode, even when the sidebar is in `shell` mode. Detach without stopping Pi with Ctrl+\. SSH requires a TTY and does not support remote commands or forwarding. It runs as root inside the add-on with access to Home Assistant files and credentials; only authorize trusted keys and do not expose the port publicly.
- **UI mode**, **Font size**, **Cursor style**, and **Blinking cursor** control the terminal.

Example in YAML configuration mode (the same lists can be edited in the form):

```yaml
pi_settings:
  - name: defaultProvider
    value: '"anthropic"'
  - name: defaultModel
    value: '"claude-sonnet-4-5"'
  - name: compaction
    value: '{"enabled":true}'
pi_packages:
  - 'npm:@example/pi-tools'
npm_packages:
  - '@tobilu/qmd'
mcp_auto_discovery: true
mcp_servers:
  - name: docs
    config: '{"url":"https://example.com/mcp"}'
env_vars:
  - name: ANTHROPIC_API_KEY
    value: 'your-api-key'
```

The add-on manages only the specified top-level settings and package entries in `/data/.pi/agent/settings.json`; other Pi-managed settings are preserved. Removing a managed setting deletes that key on restart. Pi can modify settings interactively, but configured keys are reapplied on restart. Use Pi's native configuration files in `/data/.pi/agent` for advanced configuration such as `models.json`, `mcp.json`, and keybindings. See [Pi settings](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/settings.md) and [Pi packages](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/packages.md).
