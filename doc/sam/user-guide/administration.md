---
title: "Administration"
sync_to_confluence: true
---

# Administration

Administration features are available to **Admin** users only, except Manufacturers, Suppliers, and Models, which **Maintainer** users can also manage. Access them via the **Administration** menu in the top navigation bar.

---

## User Management

**Administration → Users**

### Adding a user

1. Click **Add user**.
2. Enter name, email address, password, and role.
3. Optionally check:
   - **Must change password on next login** — forces the user to set a new password at first sign-in
   - **Two-factor authentication required** — forces the user to set up 2FA before accessing the app
4. Click **Create**.

### Editing a user

Click the **pencil icon** on a user row to change their name, email, role, or security settings. To reset a password, enter a new one in the password field.

SSO users (signed in via Microsoft) cannot have their password changed through SAM.

### Deleting a user

Click the **trash icon** on a user row and confirm. Deleted users' audit log entries are retained. A user who uploaded attachments or model photos, or who is the performer on work log entries, cannot be deleted: those records keep pointing at them. Change their role to Viewer instead.

### SSO users

When Microsoft Entra ID SSO is configured, users who sign in via Microsoft are auto-provisioned with the **Viewer** role. Promote them here as needed.

---

## Asset Types

**Administration → Asset Types**

Asset types categorise assets (Projector, Display, Audio Processor, etc.).

- **Create** — click **Add type**, enter a name.
- **Edit** — click the pencil icon to rename or configure the Prometheus scrape template.
- **Delete** — only possible if no assets of that type exist.
- **Maintenance presets** — expand a type to define reusable maintenance task descriptions for work logs.
- **Hostname format** — expand a type and set an optional regular expression under **Hostname format (regex)**. When set, hostnames entered for assets of this type must match it (checked case-insensitively); leave it empty to fall back to the generic domain-name check. Hostnames are always globally unique across every asset, regardless of type or status.
- **Brand-specific scrape templates** — expand a type and use **Add override** under **Brand-specific scrape templates** to give a manufacturer under that type its own Prometheus scrape template (e.g. because that brand needs a different exporter). Assets of that type and manufacturer use the override; every other manufacturer keeps using the type's default template.

---

## Manufacturers

**Administration → Manufacturers** (Admin and Maintainer)

Manufacturer names used across all assets.

- **Create / Edit / Delete** — same pattern as asset types.
- **Merge** — combine duplicate manufacturer entries. All assets, stock items and models from the source manufacturer are reassigned to the target, then the source is deleted. A source model whose name already exists under the target manufacturer (same asset type) is folded into that model.

---

## Suppliers

**Administration → Suppliers** (Admin and Maintainer)

Suppliers (resellers/vendors you purchase from — distinct from manufacturers) with an optional contract reference and contact info, for supply-chain evidence.

- **Create / Edit / Delete** — deletion is blocked while assets still reference the supplier.
- **Default window** — expand a supplier to set a *Default from* / *Default until* period. Assets created within that period without an explicit supplier are assigned this supplier automatically (manual creation, CSV import, and stock deployment alike). Leave *until* empty for open-ended. Windows may not overlap between suppliers. The pre-filled supplier can always be overridden per asset in the asset form.

---

## Models

**Administration → Models** (Admin and Maintainer)

Models are a fixed list, scoped by asset type and manufacturer — assets and stock items pick from this list rather than typing a free-text name. Only admins and maintainers can add new models here; if hardware isn't listed yet, add it first before it can be selected on an asset or stock item.

- **Filter** — narrow the list by asset type and/or manufacturer using the two dropdowns above the list.
- **Create / Edit / Delete** — click **Add model**, or the pencil icon on a row, to set its asset type, manufacturer, and name. Deletion is blocked while any asset or stock item still references the model.
- **SKU** — an optional SKU / part number, shown next to the model in the list. It is not unique: several models may share one.
- **Photos** — when editing a model, add JPEG, PNG or WebP photos (up to 50 MB each). The first photo is the main one; use **Make main** on another photo to move it to the front, or the bin icon to remove a photo (after confirmation). A new model must be saved first before photos can be added. Photos move along when models are merged.
- **Merge** — editing a model's type, manufacturer, and/or name to a combination that already exists offers to merge the two instead of blocking the save; every asset and stock item from the source model is reassigned to the target, then the source is deleted. If the merge crosses asset types (correcting a model that was filed under the wrong type), those assets and stock items are moved to the target's type along with it — in one step, no need to retype them separately first.
- **Possible duplicates** — below the list, spellings that look similar (typos, abbreviations) are surfaced for review, with a one-click merge if they're really the same model. Only models under the same asset type are ever compared — the same name under two different types is a legitimate distinct catalog entry, never a suggested merge. Each entry shows its manufacturer as context, since spelling similarity alone can't tell apart genuinely different products (e.g. "...RX" vs "...TX" variants).

---

## Audit Log

**Administration → Audit Log**

Every create, update, delete, import, and export action is recorded with the user's email, timestamp, IP address, and a before/after diff of changed fields. Authentication events are recorded too: successful logins, failed logins (with the reason, including failed 2FA codes), and logouts.

Use the **search box** and **filter dropdowns** to narrow by action type (CREATE, UPDATE, DELETE, IMPORT, EXPORT, LOGIN_SUCCESS, LOGIN_FAILED, LOGOUT) or entity type (Asset, Location, User, etc.).

Retention is configured in **Settings → Security & compliance** and enforced by a scheduled purge script — entries cannot be deleted through the UI or API.

---

## Export

**Administration → Export**

Download a full CSV export of all assets. The export includes all fields, MAC addresses, custom fields, and location paths.

---

## Settings

**Administration → Settings**

Application-wide configuration managed through the UI. Changes take effect immediately without a server restart. This includes:

- **General** — hostname / MAC address / location URL templates. Each turns a
  value into a clickable link to an external system. Point them at Grafana to
  reach the dashboards from SAM:
  `https://grafana.example.com/d/sam-device/device?var-hostname={hostname}` for
  hostnames, and
  `https://grafana.example.com/d/sam-room/room?var-fi_number={fi_number}` for
  locations, which adds a *Monitoring* badge to the location page. A location
  without an FI number shows no link.
- **Branding** — site name, logo, favicon, background.
- **Security & compliance** — require two-factor authentication for all local accounts, audit log retention (days), the default asset owner (e.g. a team account applied to new assets when no owner is chosen), and which fixed work-log item + period counts as the periodic inventory review on the compliance dashboard.
- **Work log items** — define fixed work log items (e.g. *Review asset list*) that technicians can select on a location's work log. These power location coverage reports. See [Work Logs](work-logs.md#fixed-work-log-items).

---

## Compliance Dashboard

**Administration → Compliance**

One page aggregating the NIS2 evidence gaps, each as a stat card with an expandable sample list:

- **Assets without owner** and **assets unclassified** (no criticality on the asset or its type)
- **Assets past end-of-support** (plus how many have no date at all)
- **Locations not reviewed** — leaf locations missing the configured review work-log item within the review period
- **Local users without 2FA** and the **audit forwarding backlog**

The hostname compliance report (per-type hostname pattern conformity) lives on the same page. The same numbers are exported as Prometheus gauges — see [Integrations](../technical/integrations.md).

---

## Access Review

**Administration → Users → Export CSV**

Downloads a CSV of every account with name, email, role, provider, 2FA status and **last login** — the artifact for periodic access reviews. The user table also shows the last-login column, sortable, so stale accounts stand out.

---

## Decommissioned Assets

**Decommissioned** (sidebar)

Lists all decommissioned assets across all locations. Use the search box to find a specific device.

Decommissioning an asset requires choosing a **disposal method** (wiped / destroyed / returned / resold / other) and optionally a note; SAM records who performed the decommissioning. These appear on the asset detail page and in the decommissioned CSV export as disposal evidence.

Admins can **reinstate** a decommissioned asset — it returns to its last recorded location with status INSTALLED and its disposal record is cleared.
