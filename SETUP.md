# Setup: put ZeptoAssist AI online

You need a GitHub account, a Netlify account and a Google account. No coding.

**Important:** the AI key is like a password. Never paste it in a chat, a file or a screenshot.

## 1. Get a free Gemini key
1. Open https://aistudio.google.com/apikey and sign in.
2. Create a key and copy it. Do not add billing, so it stays free.

## 2. Put the code on GitHub
1. Unzip the project on your computer.
2. On GitHub, make a new repository called `zeptoassist-ai`. Choose Public. Do not add a README.
3. Click "uploading an existing file". Open the unzipped folder, select everything inside it, and drag it in.
4. Check that the `.github` folder is in the list. Then commit.

## 3. Put the site on Netlify
1. In Netlify, add a new project by importing it from GitHub. Choose `zeptoassist-ai`.
2. Leave the build settings as they are.
3. Add an environment variable (a hidden setting). Name: `GEMINI_KEY`. Value: your key.
4. Deploy, then open the site and send "my milk was expired".

If a yellow bar says the key is not set, check the name `GEMINI_KEY`, then deploy again.

## 4. Get your real test score
1. In your GitHub repository, open Settings, then "Secrets and variables", then Actions.
2. Add a new repository secret. Name: `GEMINI_KEY`. Value: the same key.
3. Open the Actions tab, choose "Run the AI test", and click "Run workflow".
4. It takes about 10 minutes, because the free plan allows only a few messages a minute.
5. The scores appear on the "Test report" page after Netlify updates the site.

Each full test uses at least 62 AI calls from your free daily limit. Do not run it just before an interview.

## Before you share the link
- Try all ten situations yourself, on your phone too.
- Read the mistakes on the Test report page. Interviewers like to ask about these.
- Read every complaint in `tests/complaints.json` and check that you agree with the right answer.
