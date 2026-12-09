# ATHX PC Agent

Connects isokinetic machines that run your **licensed PC software** (Biodex, Humac/CSMi, Cybex, Kin-Com, Con-Trex, …) to AthleteCoin. You don't have to modify that software or run it in a different way.

1. In the licensed software, turn on data export to a folder:
   - **Fast-Twitch / Ariel CES:** in the exercise options, turn on **DATABASE**. Each session is then written to an ASCII text file. Point the agent at the folder those files land in.
   - **Biodex / Humac / Cybex:** export raw data (time, torque, velocity and position), e.g. to `C:\Biodex\Export`.
2. Install Node.js 18+ from https://nodejs.org on that PC.
3. Copy `config.example.json` → `config.json`. Fill in your **station key** (ask the AthleteCoin admin, see below) and the export folder.
4. Double-click `start-windows.bat`. On a Mac/Linux, run `node athx-pc-agent.mjs` instead.

Every new export is uploaded. The server recomputes power (torque × angular velocity) and work from the raw samples, and credits the athlete with ATHX.

**Which athlete?** The agent checks these, in order:
1. A file name like `johndoe__set1.csv` (two underscores after the username).
2. The file's `Patient`/`Name`/`Subject` line, if it's the athlete's AthleteCoin username (numeric patient IDs are ignored).
3. `defaultAthlete` in the config.

**Station key (admin):**
```bash
curl -X POST https://athx-rewards.onrender.com/admin/stations \
  -H "x-admin-key: <ADMIN_KEY>" -H "content-type: application/json" \
  -d '{"id":"tucson-clinic","label":"Tucson Clinic"}'
```

**Without the agent:** open the ISO Connect web app on the PC → **Import** tab → drop the export files in.
