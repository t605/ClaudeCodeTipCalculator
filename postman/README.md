# Postman collection

`tip-calculator.postman_collection.json` is an export of the Postman collection "Tip Calculator" (public workspace "My Training Workspace"). The workflow [api-tests.yml](../.github/workflows/api-tests.yml) runs it with Newman every night at 04:00 UTC, after every API deploy and by hand, and publishes the report at https://t605.github.io/TipCalculator/reports/postman/

`live.postman_environment.json` holds the addresses only. The passwords come from the repository secrets `ADMIN_PASSWORD` and `DEMO_PASSWORD` at run time and are never written here or into the report.

## After changing the collection in Postman

Export it again so the nightly run uses the new version:

1. In Postman, click **…** next to the collection **Tip Calculator** and choose **Export**.
2. Keep **Collection v2.1** and click **Export**.
3. Save the file over `postman/tip-calculator.postman_collection.json` in your local copy of the repository.
4. In GitHub Desktop, commit and push it. The push itself starts a run of API tests.

## Running it on your computer

One-time setup and common Newman errors: [docs/TROUBLESHOOTING.md](../docs/TROUBLESHOOTING.md).


```powershell
npm install --global newman newman-reporter-htmlextra
newman run postman/tip-calculator.postman_collection.json -e postman/live.postman_environment.json --env-var "adminPassword=..." --env-var "demoPassword=..." -r "cli,htmlextra"
```
