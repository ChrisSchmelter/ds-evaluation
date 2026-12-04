# USWDS tokens for the Sparkbox Tokens Figma plugin

This folder lets you test [sparkbox/figma-token-sync](https://github.com/sparkbox/figma-token-sync) (the "Sparkbox Tokens" Figma plugin) against USWDS instead of foundry.

The plugin reads design tokens from a GitHub repo and syncs them with Figma variables. It was built for `sparkbox/foundry`, but it reads any repo whose token folder has a `foundry.resolver.json` and DTCG token files. This folder provides those files for USWDS.

## What "step 1" is

The plugin does two things:

1. **Pull from code** (code → Figma). It previews what would change, then updates Figma variables to match the code. This is "Step 1" in the plugin's own code.
2. **Push to code** (Figma → code). It opens a pull request with your variable changes.

This setup covers **step 1 only**. Push isn't set up: it needs write access to the repo, and the USWDS source here isn't built from these JSON files.

## What's synced

Only the USWDS kit's four single-mode primitive collections:

| Figma collection | Token file | Source in `uswds/` |
| --- | --- | --- |
| Color (`!-usa/color/…`) | `color.tokens.json` | `packages/uswds-tokens/colors/*.json`, `tokens/color/_global.scss`, `_white-transparent.scss`, `_black-transparent.scss` |
| Spacing (`!-usa/spacing/…`) | `spacing.tokens.json` | `tokens/units/spacing.scss` |
| Font (`!-usa/font-size/…`) | `font-size.tokens.json` | `tokens/font/type-scale.scss` |
| Radius (`!-usa/radius/…`) | `radius.tokens.json` | `variables/border-radius.scss` |

Everything else in the Figma file (USWDS Theme, Font type/role collections and their modes) is left alone: the plugin never touches collections it isn't told about.

Each token sets `$extensions["com.foundry.figma"].name` to the kit's exact variable name, so Pull updates existing variables instead of creating duplicates.

### What the first Pull should show

Checked against "USWDS Design Kit (Sparkbox Testing)" on 2026-12-04:

- **Will change, values (6):**
  - Five `color/red-cool` vivid grades: `5v`, `10v`, `50v`, `60v`, `70v`. The Figma kit has older hex values than USWDS 3.14.
  - `radius/pill`: 1000 → 1584. The code uses `99rem`.
- **Will change, code name (every variable):** the plugin always writes a CSS name, e.g. `var(--usa-color-red-5v)`. USWDS doesn't publish these as CSS custom properties; it uses Sass (`color("red-5v")`, `units(2)`). So treat the Dev Mode code names as placeholders.
- **New variable (1):** `!-usa/color/gray/100` (`#000000`).
- **Figma-only, left alone (2):** `spacing/touch-minimum` and `spacing/pointer-minimum`. These are aliases in Figma, not in the spacing scale.

## Regenerate the token files

After changing anything in `uswds/`:

```bash
node figma-tokens/generate-uswds.mjs
```

The plugin reads from GitHub, not from your computer. Commit and push the regenerated files before you Pull.

## Setup

### 1. Put the token files on GitHub

The plugin reads `figma-tokens/uswds/` from a branch on GitHub. Currently it's on the `figma-tokens-uswds` branch of [ChrisSchmelter/ds-evaluation](https://github.com/ChrisSchmelter/ds-evaluation/tree/figma-tokens-uswds/figma-tokens), a fork of `amazingrando/ds-evaluation`. If you don't have write access to a repo, GitHub Desktop offers to fork it when you click **Publish branch**.

### 2. Make a read-only GitHub token

The repo is public, so a read-only token from your own account is enough:

1. Go to GitHub → avatar → Settings → Developer settings → Personal access tokens → Fine-grained tokens → **Generate new token**.
2. Name: `Figma tokens plugin (USWDS test)`. Expiration: 30 days.
3. Resource owner: **your own account**. Repository access: **Public repositories (read-only)**.
4. Generate, then copy the token (it starts with `github_pat_`).

### 3. Install the plugin in Figma (desktop app)

1. Download the plugin repo: `sparkbox/figma-token-sync` → Code → Download ZIP. Unzip it, for example to `~/Documents/AIExpedition/figma-token-sync`.
2. In Figma: **Plugins → Development → Import plugin from manifest…**, then pick its `manifest.json`.
3. If Figma won't import it: **Plugins → Development → New plugin…** to get an ID, put it in the `"id"` line of `manifest.json`, and import again.

### 4. Connect it to USWDS

Open **USWDS Design Kit (Sparkbox Testing)**, run **Plugins → Development → Sparkbox Tokens**, open **Settings** and enter:

| Setting | Value |
| --- | --- |
| GitHub token | the token from step 2 |
| Owner | `ChrisSchmelter` (whoever owns the repo the branch is on) |
| Repository | `ds-evaluation` |
| Branch | `figma-tokens-uswds` |
| Token folder | `figma-tokens/uswds` |

Click **Save**. Skip **Test connection**: it reports an error for a read-only token, because it also checks the write access Push needs. Pull works without write access.

### 5. Pull

Click **Pull from code** and read the preview; nothing changes yet. **Apply these changes** saves a restore point in version history first ("Before token Pull from ds-evaluation@…"), then updates the variables. To undo: File → Show version history → restore that version.
