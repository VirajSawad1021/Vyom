# Set up Vyom

This takes you from nothing to a running app on Windows, macOS or Linux. Only steps 1 to 3 are needed. The forecaster and Supabase are optional.

## 1. Install Node.js and Git

You need [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org/en/download) 22.13 or newer. Check them in a terminal (PowerShell on Windows):

```
git --version
node --version
```

An older Node.js won't work, even 22.12, because Vyom keeps accounts in Node's own SQLite.

- **Windows and macOS:** download the installer from the Node.js page.
- **Linux:** the version in your package manager may be too old. The Node.js page also shows how to install it with a version manager such as nvm.

Close the terminal and open it again after installing.

## 2. Get the code

```
git clone https://github.com/VirajSawad1021/Vyom.git
cd Vyom
npm install
```

Some warnings during `npm install` are normal. It worked if the last lines say that packages were added.

## 3. Start it

```
npm run dev
```

Keep this terminal open and go to http://localhost:3400/shop. You should see the sample café. The first page takes a few seconds, and needs the internet once to fetch the font. Press `Ctrl+C` in the terminal to stop Vyom.

You can create an account straight away. It is kept in `data/vyom.db` on your computer, which Git ignores.

## 4. Check your copy

Do this before you open a pull request:

```
npm test
npm run lint
npm run typecheck
npm run build
```

## Optional: the trained forecast

Vyom already forecasts without this. It adds trained models, for files that cover ten weeks or more.

1. Install [uv](https://docs.astral.sh/uv/getting-started/installation/). It gets the right Python for you.
2. Keep `npm run dev` running, open a second terminal in the `Vyom` folder, and run:

   ```
   npm run forecast
   ```

3. The first run downloads its packages and the model's weights (112 MB). It is ready when you see `Uvicorn running on http://127.0.0.1:8310`. Opening that address should show `{"ok":true}`.

To run its tests, use `uv run pytest` inside the `forecast` folder.

## Optional: Supabase

Use this only if you want accounts and files online instead of on your computer.

1. Make a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, and run each file from `supabase/migrations` once, in the order of their names.
3. Copy `.env.example` to `.env.local`: `cp .env.example .env.local`, or `copy .env.example .env.local` on Windows.
4. In `.env.local`, fill in `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the project's settings. Use the publishable key, never the secret one.
5. Under **Authentication**, **URL Configuration**, set the Site URL to `http://localhost:3400` and allow `http://localhost:3400/shop` and `http://localhost:3400/api/google/back`.
6. Stop Vyom and start it again.

Accounts you made on your computer are not moved. To go back to them, empty both lines and restart.

**Never commit `.env.local` or show it in a screenshot.** Git ignores it, but check before you share anything.

## Optional: bill photos and voice

1. In `.env.local`, fill in `HF_TOKEN` to read bill photos. Make the token at [Hugging Face](https://huggingface.co/settings/tokens) with the permission "Make calls to Inference Providers".
2. Fill in `ELEVENLABS_API_KEY` for spoken questions and answers. Make it at [ElevenLabs](https://elevenlabs.io) under Developers, API Keys.
3. Stop Vyom and start it again.

Both services have free limits. After those, they may charge the account the key belongs to.

## Common problems

| What you see | What to do |
|---|---|
| `EADDRINUSE: address already in use` with port `3400` | Vyom is probably already running in another terminal. Stop it there with `Ctrl+C`, or see below |
| `EADDRINUSE` or `address already in use` with port `8310` | The forecaster is already running. Use that one |
| `No such built-in module: node:sqlite` | Node.js is older than 22.13. Install a newer one, then run `npm install` again |
| `bad option: --experimental-strip-types` | The same |
| `npm.ps1 cannot be loaded because running scripts is disabled` (Windows) | Use Command Prompt instead of PowerShell, or run `npm.cmd` in place of `npm` |
| `Cannot find module` or `next: not found` | Run `npm install` in the `Vyom` folder |
| `uv: not found`, or `'uv' is not recognized` | Install uv, then close the terminal and open it again |
| The build can't fetch `Host Grotesk` | The font comes from Google Fonts. Check your internet connection and try again |
| "Vyom can't reach its online database" | Check the internet connection and both Supabase lines in `.env.local`, then restart |
| You want to start with no accounts | Stop Vyom and delete the `data` folder. This deletes every account and file saved on your computer |

### Find what is using port 3400

Windows, in PowerShell. The last number on each line is the process id:

```
netstat -ano | findstr :3400
taskkill /PID <process id> /F
```

macOS and Linux:

```
lsof -i :3400
kill <process id>
```

Check that it is a program you know before you stop it. To use another port for now, run `npx next dev -H localhost -p 3401` and open http://localhost:3401.

## Still stuck?

[Open an issue](https://github.com/VirajSawad1021/Vyom/issues) with your system, your Node.js version and the full error message. Leave out keys and real sales files.
