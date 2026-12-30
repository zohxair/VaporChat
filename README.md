# VaporChat

Free chat in your browser: messages, photos, voice notes, voice calls and video calls. Nothing to install.

**Try it: [vapor.zohair.website](https://vapor.zohair.website)**

![The VaporChat sign-in page](docs/front.webp)

## What it does

- **Sign in** with Google, or with a code sent to your email
- **Usernames:** pick one, and people find you by it. Your email stays private
- **Chats:** text, photos and voice notes, with ticks for sent and seen
- **Calls:** voice and video, plus a Calls page that lists the ones you made, got and missed
- **Phone and computer:** one site for both, with a light and a dark mode

![A chat in VaporChat](docs/chats.webp)

![Chats, a conversation, calls and a call on a phone](docs/phone.webp)

## How it's built

| Part | Made with |
| --- | --- |
| Site | Plain HTML, CSS and JavaScript, no framework and no build step |
| Hosting | GitHub Pages |
| Accounts, messages and files | Supabase, with database rules so people can only read their own chats |
| Calls | WebRTC, straight between the two browsers |

## Run your own copy

1. Create a Supabase project and run `supabase/schema.sql` in the SQL Editor.
2. Under Authentication, turn on Google and Email, connect an email sender (SMTP), and put `{{ .Token }}` in the Magic Link and Confirm Signup emails.
3. Put your project URL and publishable key in `config.js`.
4. Host the folder anywhere that serves plain files.

If `config.js` is empty, the site runs as a demo with sample chats.

## Credits

Made by [Zohair Naqvi](https://www.zohair.website). Sea photo from [Unsplash](https://unsplash.com/photos/8jtpJZJcWz4).
