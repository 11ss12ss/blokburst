# Getting Blokburst online

About 25 minutes, all free. Do the parts in order.

Tip: if you connect the **Supabase connector** in Claude first, Claude can do steps 2 to 4 and step 10 for you. Just say "set up Supabase".

---

## Part 1: Supabase, your database and logins (10 min)

1. Go to **supabase.com** and click **Start your project**. Sign in with GitHub (easiest).
2. Click **New project**.
   - Name: `blokburst`
   - Database password: click **Generate** and save it in your password manager. You won't need it day to day.
   - Region: the one closest to you. Plan: **Free**.
   - Wait about 2 minutes while it sets up.
3. In the left menu open **SQL Editor**, click **New query**, paste everything from `supabase/schema.sql`, and click **Run**. It should say *Success*.
4. Open **Project Settings**, then **API** (sometimes called **Data API**). Copy:
   - **Project URL** (starts with `https://`)
   - **anon public** key (a long string)

   Open `js/config.js` and paste them in place of the `PASTE_...` text. Save the file.

## Part 2: GitHub, where the code lives (5 min)

5. Go to **github.com**, click **New repository**, name it `blokburst`, and click **Create repository**.
6. On the next page click **uploading an existing file**. Drag in **everything inside** the `blokburst-site` folder (the files and folders, not the folder itself). Click **Commit changes**.

## Part 3: Vercel, which puts it on the web (5 min)

7. Go to **vercel.com** and sign up **with GitHub**.
8. Click **Add New**, then **Project**, find `blokburst`, and click **Import**. Leave every setting as it is and click **Deploy**.
9. When it finishes you get a web address like `blokburst.vercel.app` (or `blokburst-something.vercel.app`). Copy it.

## Part 4: Connect them (5 min)

10. Back in Supabase, open **Authentication**, then **URL Configuration**:
    - **Site URL**: your Vercel address, for example `https://blokburst.vercel.app`
    - **Redirect URLs**: click **Add URL** and enter `https://blokburst.vercel.app/**` (your address followed by `/**`)
11. Open your site, click **Create an account**, and sign up. Open the confirmation email and click the link. Pick your username.
12. Make yourself the owner: in Supabase **SQL Editor**, run this (with your email):
    ```sql
    insert into public.staff (user_id, role)
    select id, 'owner' from auth.users where email = 'you@example.com'
    on conflict (user_id) do update set role = 'owner';
    ```
13. Reload your site. The **Moderation** tab appears. Done!

---

## Before inviting lots of people

- **Emails:** Supabase's built-in email sender only sends a few emails per hour, which is fine for testing. Before a real launch, set up a free email sender (for example Resend) under **Authentication > Emails > SMTP Settings**. Claude can walk you through it.
- **Delete account:** to let players fully delete their login, deploy the function in `supabase/functions/delete-account`. Ask Claude to deploy it with the Supabase connector.
- **Google sign-in (optional):** turn it on in **Authentication > Providers > Google** (needs a free Google Cloud setup, about 10 minutes). Then set `GOOGLE_LOGIN: true` in `js/config.js`.
- **Free plan limits:** a free Supabase project pauses after a week with no visitors (one click to wake it). Live multiplayer and chat use "realtime messages", and the free plan includes a monthly allowance that is plenty for testing with friends.
- **Old accounts:** accounts from the Claude test version don't move over automatically. Friends sign up again on the new site.

## Changing the game later

The game lives in `index.html`. When Claude updates the game, it rebuilds this folder. Upload the changed files to GitHub the same way (drag them in and commit) and Vercel puts them online within a minute.
