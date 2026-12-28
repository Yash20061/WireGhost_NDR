# WireGhost NDR dashboard: user guide

Dec 27, 2026 · @Jay

The WireGhost dashboard shows suspicious activity in the shop’s AWS network, explains why each alert fired, and lets an admin cut off a compromised host and later restore it.

## Getting started

1. Make sure the API and the dashboard are running (see the project README).
2. Open **http://localhost:5173** in your browser.
3. Sign in with your username and password. Usernames ignore capital letters and spaces; passwords must match exactly.

Your role decides what you can do:

| Role | Can view everything | Dismiss alerts, close false positives, take ownership | Isolate and restore hosts |
| --- | --- | --- | --- |
| Analyst | Yes | Yes | No |
| Admin | Yes | Yes | Yes |

Sessions last 8 hours. Every sign-in is recorded in the audit log. In the demo setup the accounts are `admin` / `admin-change-me` and `analyst` / `analyst-change-me`; change these before anyone else uses the system.

## Finding your way around

Every page has the same frame: a menu on the left and a search bar across the top.

- **Menu:** Overview, Incidents, Alerts and Audit log. A red number on Incidents is the count of open HIGH incidents; a grey number on Alerts is the count of alerts nobody has reviewed yet.
- **Pipeline status** (bottom of the menu): a pulsing cyan dot means Flow Logs are arriving; a red dot and “Pipeline delayed” means no batch for over 20 minutes, so recent activity may be missing.
- **Search:** type an IP, host name or rule and press Enter to search all alerts.
- **Your name** (top right) shows your role. The arrow button next to it signs you out.

Pages refresh themselves every 30 seconds, so you don’t need to reload. Flow Logs reach the system a few minutes after the traffic happens, so the newest few minutes are never shown; the Overview says how current the data is.

## The Overview page

Start every shift here: it shows what needs a decision first, then the state of the network. Read it from top to bottom.

1. **Decision banner** (red, only when needed): the most urgent open HIGH incident. Click **Review incident** to open it.
2. **Key figures:**
   - Open incidents, and how many are HIGH
   - Alerts in the last 24 hours, and how many are not yet reviewed
   - Hosts monitored, and whether all of them are sending logs
   - Detection delay: the median time from the first suspicious flow to the alert (target: under 15 minutes)
   - Alerts dismissed as false positives, as a share of all alerts
3. **Open incidents:** sorted HIGH first, then by score. Each row shows the attack chain (for example Port scan › Path not in policy › Upload to external) and a score bar. Click a row to open it.
4. **Hosts:** each server with its IP and status dot. See the quick reference below for what the dots mean.
5. **Traffic leaving the VPC:** megabytes sent out of the network every 5 minutes. The grey band is the normal range; a line far above it is unusual. Switch between the last 1 hour, 24 hours and 7 days at the top right. The scale is logarithmic so normal traffic and big spikes both stay readable.
6. **Latest alerts:** the six newest alerts, each linked to its incident.

## Investigating an incident

An incident is a group of related alerts on the same hosts within about 30 minutes, told as one story. Open one from the Overview, the Incidents page or any incident link.

1. **Read the header.** It shows severity and score, status, when it opened, who owns it, and a one-paragraph summary.
2. **Take ownership** if nobody has, so the team knows who is working on it.
3. **Check “Why this was flagged”.** Each alert adds points; the total is the incident score. The white line marks 70, where an incident becomes HIGH.
4. **Read “What happened”.** Alerts are listed in time order. Each one gives a plain-English explanation and, in the dark box, the raw flow record it is based on, so you can check the evidence yourself.
5. **Check “Affected”.** It lists the internal hosts involved with their status, and any address outside the network.
6. **Read “What Flow Logs can’t tell us”.** Flow Logs show who talked to whom and how much, not what was sent. Confirm with host logs before drawing conclusions.
7. **Decide:**
   - It’s a real attack in progress: isolate the host (next section, admins only).
   - It’s legitimate activity, such as a planned backup or test: click **Mark false positive** and give the reason. The incident closes and its alerts are dismissed.
   - Not sure yet: keep it open and keep investigating. The Activity list records what has been done so far.

## Isolating and restoring a host (admins)

Isolation cuts a host off from every other host and the internet, leaving only SSH from admin-01, so an attack in progress stops. Analysts see the button greyed out.

**To isolate:**

1. On the incident page, click **Isolate host…**.
2. Pick the host. Only hosts the incident marks as compromised or affected are offered; the likely compromised one is selected first.
3. Read what will happen and the impact warning. Isolating web-01 takes the shop offline for customers.
4. Type the reason. It is saved in the audit log.
5. Tick “I understand the impact”. The **Isolate** button only works after steps 4 and 5.
6. Click **Isolate**. The incident becomes **Contained** and a cyan banner shows the host’s new security group.
7. Check the next log batch a few minutes later: an upload that was already running can survive the change.

Behind the scenes, the system saves the host’s original security groups and attaches a quarantine group instead.

**To restore:** once the cause is found and fixed, click **Restore** on the same incident and confirm. The saved groups go back on exactly as they were, and the incident returns to Open so the investigation can be finished. A host must be restored before its incident can be closed as a false positive.

In the current lab setup isolation runs in dry-run mode: it records the change but does not touch AWS. Your team switches it to real AWS mode when ready.

## Working the alerts queue

The Alerts page lists every alert so you can review each one once: follow it to its incident, or dismiss it with a reason.

- **Status tabs:** Open (not dismissed), Dismissed, or All.
- **Severity buttons:** click HIGH, MED or LOW to hide or show that level. A dashed outline means hidden.
- **Filter box:** narrows the list by IP, host, rule or incident ID as you type.
- Filters are kept in the page address, so you can bookmark a view or send it to a teammate.

**To dismiss false positives:**

1. Tick the alerts. The box in the header selects every open alert shown.
2. Click **Dismiss as false positive…** in the bar that appears.
3. Type why they are harmless, for example “Scheduled port-scan test from test-01”, and click **Dismiss**.

Dismissed alerts move to the Dismissed tab and count towards the false-positive rate on the Overview. The reasons help your team tune the detection rules, so make them specific.

## The audit log

The Audit log page records who did what and when, newest first: sign-ins, ownership changes, dismissals with their reasons, false-positive closures, and every isolation and restore with the saved security groups and the reason given. Entries cannot be edited or deleted from the dashboard. Use it to reconstruct a response afterwards or to check who isolated a host. Each incident’s Activity list shows the same entries for that incident only.

## Quick reference

Severity is always written as a word, and colours back it up.

| Severity | Colour | Meaning | Incident score |
| --- | --- | --- | --- |
| HIGH | Coral | Clear policy violation or data leaving the network; act now | 70 or more |
| MED | Amber | Unusual and worth checking soon | 40 to 69 |
| LOW | Blue | Worth knowing; often explained by tests or maintenance | Under 40 |

| Host dot | Status | Meaning |
| --- | --- | --- |
| Cyan ring | Normal | No open alerts |
| Amber | Affected | Involved in an incident, for example data was read from it |
| Coral | Likely compromised | The source of suspicious activity |
| Solid cyan | Isolated | Cut off by an admin; only SSH from admin-01 works |

| Incident status | Meaning |
| --- | --- |
| Open · needs decision | Being investigated; no host isolated |
| Contained | At least one host is isolated |
| False positive | Closed as harmless; its alerts are dismissed |

Alert rules and their points: port scan 20, connection not in the allowed paths 40, large transfer between internal hosts 30, upload to an external address 30, regular beacon to a new external address 20.

## Troubleshooting and limits

| Problem | What to do |
| --- | --- |
| “Wrong username or password” | Type the password by hand rather than pasting it, and clear anything the browser filled in. Passwords must match exactly, hyphens included. |
| “Can’t reach the API” | The API server is not running. Start it (see the README) and reload. |
| Sent back to the sign-in page | Your 8-hour session ended. Sign in again; you return to the page you were on. |
| Isolate button greyed out | You are signed in as an analyst. Ask an admin. |
| “Pipeline delayed” in the menu | No Flow Logs for over 20 minutes. Check the log delivery to S3 before trusting the quiet. |
| Nothing new for a few minutes after an event | Normal: Flow Logs arrive a few minutes late. Wait for the next batch. |

Remember what the system cannot do. An alert means the traffic was unusual, not that it was malicious. A large transfer is not proof of theft, and a connection is not proof of a successful login. Flow Logs never show what was inside the traffic, so confirm with host logs before you act on a hunch.
