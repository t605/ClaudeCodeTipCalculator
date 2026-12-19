# Troubleshooting and first-time setup

**Do this once, on a new computer, before the first test run.** After that you only pull the latest code (step 3) and run the tests.

Everything here is for Windows and PowerShell, and everything is free. When a step installs a new program, **close PowerShell and open it again** before the next step, because a window opened earlier doesn't see the new command.

## First-time setup

### 1. App Installer (gives you `winget`)

`winget` installs programs with one command. It comes with **App Installer** from Microsoft.

1. Open **Microsoft Store** (Start menu, type "Store").
2. Search for **App Installer** and open it.
3. Click **Get** or **Update** (if it says **Open**, it is already installed and up to date).
4. In a new PowerShell window check:
   ```powershell
   winget --version
   ```
   It shows a version such as `v1.9.x`.

### 2. Node.js and npm

1. Check whether it is already there:
   ```powershell
   node --version
   npm --version
   ```
2. If PowerShell says the command is not recognized, install the **LTS** version from https://nodejs.org (the big green button), with the default options. Or: `winget install OpenJS.NodeJS.LTS`.
3. Open a new PowerShell window and check again.

### 3. The code: GitHub Desktop

1. Install GitHub Desktop from https://desktop.github.com and sign in.
2. First time: **File** > **Clone repository** > **GitHub.com** tab > choose `t605/TipCalculator` > **Clone**.
3. Every time before testing: click **Fetch origin**, then **Pull origin** if it appears. This brings the newest tests and settings.
4. To open PowerShell in the project folder from GitHub Desktop: once, set **File** > **Options** > **Integrations** > **Shell** to **PowerShell**; from then on use **Repository** > **Open in PowerShell**. Or open PowerShell yourself and `cd` to the folder, for example `cd "D:\path\to\TipCalculator"`.

### 4. The project's packages

In the project folder:
```powershell
npm install
```
It reads `package.json` and installs Vite, Vitest and Playwright for this project. Run it again after a Pull that changed `package.json`.

### 5. Playwright browsers

```powershell
npx playwright install
npx playwright --version
```
The first command downloads the browsers Playwright drives (a few hundred MB, once). The second shows the version, for example `Version 1.66.1`. How to run the UI tests: [e2e/README.md](../e2e/README.md).

### 6. Postman (desktop app)

1. Install it from https://www.postman.com/downloads/ and sign in.
2. The collection is in the workspace **My Training Workspace**: **Tip Calculator**, with the environments **Tip Calculator - Live** and **Tip Calculator - Local**.
3. Passwords go only into **Current value** of `adminPassword` and `demoPassword` in the environment, never into Initial value: the workspace is public.

### 7. Newman (runs the Postman collection from PowerShell)

```powershell
npm install --global newman newman-reporter-htmlextra
newman --version
```

The repository already has the collection and an environment without passwords in [postman/](../postman/). Run from the project folder, with your passwords instead of the dots, and the report saved into your QA folder:

```powershell
newman run postman/tip-calculator.postman_collection.json -e postman/live.postman_environment.json --env-var "adminPassword=..." --env-var "demoPassword=..." -r "cli,htmlextra" --reporter-htmlextra-export QA/reports/newman-report.html
```

If you prefer your own export: in Postman click **…** next to the collection > **Export** > **Collection v2.1** > **Export**, and for the environment **Environments** > **…** next to it > **Export**. Save both into the `QA` folder of the project and use those file names in the command. The `QA` folder is not uploaded to GitHub (it is in `.gitignore`), so your files stay on your computer.

### 8. k6 (load test)

```powershell
winget install k6 --source winget
k6 version
```
Without winget: download and run the official installer https://dl.k6.io/msi/k6-latest-amd64.msi (from Grafana's install page). How to run the load test: [load/README.md](../load/README.md).

### 9. A folder for reports

```powershell
mkdir QA\reports
```
Keep Newman, k6 and other reports there. Playwright keeps its own report in `playwright-report/` (open it with `npx playwright show-report`).

### Check everything at once

```powershell
winget --version; node --version; npm --version; npx playwright --version; newman --version; k6 version
```
Every line should print a version. A line that says "not recognized" points to the step to repeat.

## Common problems

| What you see | Why | What to do |
|---|---|---|
| `winget : The term 'winget' is not recognized` | App Installer is missing or old, or PowerShell was open before it was installed | Step 1, then open a new PowerShell window |
| `node`, `npm`, `newman` or `k6` is not recognized right after installing | This PowerShell window was open before the install | Close it and open a new one |
| `npx.ps1 cannot be loaded because running scripts is disabled on this system` | Windows blocks PowerShell scripts by default | Type `npx.cmd` instead of `npx` (and `npm.cmd` instead of `npm`), or allow scripts for your user once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `Need to install the following packages: playwright ... Ok to proceed?` | The project's packages aren't installed, or the code isn't up to date, so `npx` wants to download Playwright separately | Answer `n`. In GitHub Desktop **Fetch origin** > **Pull origin**, then `npm install` in the project folder (steps 3 and 4) |
| `Executable doesn't exist ... Please run: npx playwright install` | Playwright's browsers aren't downloaded yet, or Playwright was updated | `npx playwright install` (step 5) |
| Newman: `could not find "cli htmlextra" reporter` | PowerShell split `cli,htmlextra` into two words | Put the list in quotes: `-r "cli,htmlextra"` |
| Newman: `could not find "htmlextra" reporter` | The reporter isn't installed | `npm install --global newman-reporter-htmlextra` (step 7) |
| Newman: `could not load environment` (or collection) | The file name or folder in the command doesn't match the real file | Check the name in File Explorer (with file extensions shown) and copy it exactly; run the command from the project folder |
| Many tests fail with `401` one after another | The first login failed (wrong admin or demo password), so every request after it has no token | Look at the **first** failure only. Fix the password in Postman's Current value or in `--env-var`, run again |
| Tests in folders 5.2 and 5.7 fail with `503` | Frankfurter, the rate service, didn't answer for a moment | Run again a little later |
| `npm install` prints `found N vulnerabilities` | Warnings about tools used only for building and testing, not the live site | Nothing to do. Don't run `npm audit fix --force`: it can upgrade packages in ways that break the project |
