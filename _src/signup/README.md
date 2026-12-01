# Email signup (Google Sheet)

The script to deploy is `_src/apps-script/newsletter-signup.gs`. It appends the time, the email address, and the page the form was on.

1. In the info@fulllotushealth.com account, create a Google Sheet named "Website Email Signup".
2. In that sheet: Extensions > Apps Script. Replace the default code with `newsletter-signup.gs`. Save.
3. Deploy > New deployment > type "Web app". Execute as: Me. Who has access: Anyone. Deploy and approve the permissions.
4. Copy the Web app URL (ends in /exec) into `_src/config.json` as `signup_url`, then run `python3 _src/build.py` and push.

Until `signup_url` is set, the form stays on the page and says the list is not open. It does not save the address.

After any change to the script, use Deploy > Manage deployments > Edit > New version, so the URL stays the same.
Anyone who emails to unsubscribe: delete their row. If you send mailings, include the clinic address and a way to unsubscribe.

`Code.gs` in this folder is the earlier script. It is not the one to deploy.
