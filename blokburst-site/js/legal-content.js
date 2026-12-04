/* Generated from the game by tools/build_site.py */
const MIN_AGE=13,LEGAL_DATE='December 2, 2026';
const LEGAL_CONTACT=(window.BB_CONFIG&&window.BB_CONFIG.LEGAL_CONTACT)||'';
const LEGAL_PLACE=(window.BB_CONFIG&&window.BB_CONFIG.LEGAL_PLACE)||'[your country or state]';
const LEGAL_MAIL=LEGAL_CONTACT?('<a href="mailto:'+LEGAL_CONTACT+'">'+LEGAL_CONTACT+'</a>'):'';
const LEGAL_REACH=LEGAL_CONTACT?('email '+LEGAL_MAIL+', or use <b>Report a concern</b> under Safety'):'use <b>Report a concern</b> under Safety';
window.LEGAL={
terms:{t:'Terms of Service',h:`
<p class="lg-date">Effective ${LEGAL_DATE}</p>
<p>These Terms are an agreement between you and the Blokburst team ("we", "us"). By creating an account or using Blokburst, you agree to them. If you don't agree, please don't use Blokburst.</p>
<h4>1. Who can use Blokburst</h4>
<p>You must be at least ${MIN_AGE} years old to create an account. If you are under 18, you must have permission from a parent or guardian, and they should read these Terms with you. We remove accounts that we learn belong to anyone under ${MIN_AGE}.</p>
<h4>2. Blokburst is free</h4>
<p>Blokburst is free to use. There is nothing to buy and we never ask for payment details. Bloks are a virtual currency you earn by playing. Bloks have no real-world value, can't be bought, sold or exchanged for money or anything outside Blokburst, and may be changed or reset as we run and improve the service. Anyone offering to sell or trade Bloks for money is breaking these Terms.</p>
<h4>3. Your account</h4>
<p>Keep your password secure and don't share your account. You are responsible for what happens on your Blokburst account. Usernames must follow the Community Rules, and we may reset a username that doesn't.</p>
<h4>4. What you make</h4>
<p>You keep ownership of the experiences, models, posts and other things you create. By publishing something on Blokburst, you give us a non-exclusive, free licence to store, display and run it on Blokburst, and you let other players play it, view it and, where you choose to share it, copy it into their own creations on Blokburst. This licence ends when you delete the content or your account, except for copies other players already made with your permission. Only publish things you made or have the right to use.</p>
<h4>5. Community Rules and moderation</h4>
<p>You must follow the Community Rules. Moderators may remove content, mute, warn, suspend or permanently ban accounts that break them, and may act on reports, filters or their own review. You can appeal a suspension or ban once from the notice you see when you are suspended.</p>
<h4>6. Things you must not do</h4>
<p>Don't break the law, harm others, upload anything illegal, try to access accounts or data that aren't yours, interfere with Blokburst or other players' games, use bugs or automated tools to gain an advantage, or get around a suspension or ban with another account.</p>
<h4>7. Reporting and copyright</h4>
<p>Use Report in Blokburst for content or players that break the rules. To report illegal content, a safety concern, a copyright complaint or a privacy request, use <b>Report a concern</b> under Safety. We review every report and may remove content while we look into it. Copyright owners should also read section 12.</p>
<h4>8. Early access</h4>
<p>Blokburst is an early-stage project. Features may change, break or be removed, and saved data may occasionally be lost. Blokburst is provided "as is", without warranties of any kind, to the fullest extent the law allows.</p>
<h4>9. Limits on our responsibility</h4>
<p>To the fullest extent the law allows, we are not responsible for content made by players or for indirect or consequential losses from using Blokburst. Nothing in these Terms limits rights you have under laws that can't be changed by agreement.</p>
<h4>10. Ending your use</h4>
<p>You can delete your account at any time in Settings. We may suspend or end access for anyone who breaks these Terms.</p>
<h4>11. Changes</h4>
<p>If we change these Terms in an important way, we'll ask you to accept the new version before you keep playing.</p>
<h4>12. Copyright and the DMCA</h4>
<p>We respect copyright and expect you to as well. If you believe something on Blokburst copies your work without permission, send us a notice that includes: your contact details; a description of the work; where the material is on Blokburst (a link or username); a statement that you believe in good faith the use isn't authorised; a statement, under penalty of perjury, that the information is accurate and you are the owner or allowed to act for them; and your name as a signature. To send a notice, ${LEGAL_REACH}. We remove or disable material that infringes, and we may remove the accounts of people who do it repeatedly. If your content was removed and you believe that was a mistake, you can send a counter-notice the same way.</p>
<h4>13. Governing law and disputes</h4>
<p>These Terms are governed by the laws of ${LEGAL_PLACE}, without regard to its conflict-of-law rules, and you and we agree to the courts there for any dispute, except where your local consumer-protection law gives you the right to use your own courts. If you have a problem, please contact us first so we can try to sort it out before any formal step.</p>
<h4>14. These Terms</h4>
<p>These Terms and the Privacy Policy are the whole agreement between you and us about Blokburst. If any part is found unenforceable, the rest still applies. If we don't enforce a part of these Terms right away, that isn't giving up our right to do so later.</p>`},
privacy:{t:'Privacy Policy',h:`
<p class="lg-date">Effective ${LEGAL_DATE}</p>
<p>This policy explains what Blokburst collects, why, who can see it and the choices you have. Blokburst has no ads and doesn't sell or share your data for advertising. On the website we use Google Analytics to understand how the site is used so we can make it better; see Cookies and analytics below.</p>
<h4>What we collect</h4>
<ul>
<li><b>Account:</b> your email address and password (stored securely by our sign-in provider, never readable by us), or your Google account email if you sign in with Google, plus your username and when you joined. We use your email only for signing in, account recovery and important account notices. We don't collect your real name, phone number or location.</li>
<li><b>Age check:</b> when you sign up we ask for your birth month and year only to check you are ${MIN_AGE} or older. We don't store your birth date. We store only that you passed the check and when you accepted these policies. If you don't pass, your browser remembers that so the check can't be retried.</li>
<li><b>What you make and do:</b> your avatar, Bloks, experiences, models, groups, posts, comments, likes, favorites, friends, follows, blocked players, profile text, game records and settings.</li>
<li><b>Chat:</b> your 25 most recent chat messages. Chat is public to other players and is checked by an automatic filter.</li>
<li><b>Usage (website only):</b> basic, non-identifying analytics through Google Analytics, such as the pages you visit, roughly where in the world you are (from your network address, which Google does not store), your device and browser type, and how you move through the site. We use this only to see what's working and what to improve.</li>
<li><b>Parties:</b> which friends you invited to a party or joined, and which game the party leader is playing, so the party can join together. Other players can see this.</li>
<li><b>Voice chat (website only):</b> voice goes directly between the devices of the friends in your party and is never recorded or stored by us. Voice is off until you choose to join it. Because it connects devices directly, party members could see each other's internet (IP) address. Moderators can't listen to voice chat, so use Report and Mute if someone breaks the rules.</li>
<li><b>Private messages (website only):</b> messages you send to friends, up to the last 100 per conversation. Only you and that friend can read them. They pass through the same automatic filter, and moderators can read a conversation only when a message in it is reported or to keep someone safe.</li>
<li><b>Online status:</b> whether you are online and when you were last seen, unless you choose Invisible. While you play with others, your position and avatar are shared live with players in the same experience.</li>
<li><b>Safety records:</b> reports and appeals you send, reports about you, and moderation actions such as warnings and suspensions with their reasons.</li>
<li><b>On your device:</b> display and control settings are stored in your browser.</li>
</ul>
<h4>Why we use it</h4>
<p>Only to run Blokburst: saving your progress, showing your creations to other players, multiplayer, chat, keeping players safe and enforcing the rules.</p>
<h4>Legal bases (for players in the EU, UK and similar regions)</h4>
<p>We handle your data to give you the service you asked for (to perform our agreement with you), to keep Blokburst safe and prevent abuse and to meet our legal duties (our legitimate interests and legal obligations), and, for the age check, on the basis of the step you take to confirm your age. Where we rely on legitimate interests, you can object using the contact below.</p>
<h4>Who can see it</h4>
<p>Other players can see your username, avatar, public creations, comments, chat and online status. Your bio, groups and favorites follow your privacy setting. Moderators can see reports, moderation records and chat to keep Blokburst safe. Blokburst uses Supabase to store game data and handle sign-in, and Vercel to host the website. They process data for us under their own privacy policies. Fonts are served from Blokburst's own domain, so loading them sends nothing to any third party. Some code libraries still load from public content networks (cdnjs and jsDelivr), which receive your IP address as part of any normal web request.</p>
<h4>How long we keep it</h4>
<p>Account data, including your email address, is kept until you delete your account. Chat keeps only your latest 25 messages. Reports are removed once a moderator handles them. A short record of moderation actions may be kept after an account is deleted so bans can be enforced.</p>
<h4>Your choices and rights</h4>
<ul>
<li>Download your data: Settings, then Download my data.</li>
<li>Delete your account and everything you made: Settings, then Delete account.</li>
<li>Change what others see: Settings, then Privacy.</li>
<li>Correct, restrict or object to how we use your data, or ask a question: Safety, then Report a concern, then Privacy or data request, or ${LEGAL_REACH}.</li>
</ul>
<p>Depending on where you live, you may have the right to access, correct, delete, export, restrict or object to the use of your personal data, and to not be treated differently for using those rights. We do not sell your personal information or share it for cross-context behavioural advertising. If you are in the EU or UK and think we've handled your data wrongly, you can also complain to your local data protection authority.</p>
<h4>Children</h4>
<p>Blokburst is not for children under ${MIN_AGE}, and we don't knowingly collect their information. If we learn that an account belongs to a child under ${MIN_AGE}, we delete it. Parents who believe their child has an account can contact us through Report a concern.</p>
<h4>Where your data is handled</h4>
<p>Our hosting and sign-in providers may store and process data on servers in the United States and other countries. By using Blokburst you understand your data may be handled in a country with different data-protection laws from your own. Our providers use standard safeguards to protect it.</p>
<h4>Cookies and analytics</h4>
<p>Blokburst doesn't use advertising cookies. We store a small amount of data in your own browser to run the service: that you passed the age check, your sign-in session so you stay logged in, and your display and control settings. Clearing your browser's storage for Blokburst signs you out and resets these. On the website, our sign-in provider also sets its own essential cookies to keep you logged in. The website also uses Google Analytics, which sets its own cookies to measure site usage; we've turned off advertising and cross-site features, so this is used only for basic analytics and not for ads. Analytics cookies load only after you agree: the first time you visit the website, a banner lets you accept or decline, and until you accept, Google Analytics runs in a limited mode that stores no cookies. You can change your choice anytime from the Cookie settings link in the website footer, opt out of Google Analytics on every site with Google's browser add-on at tools.google.com/dlpage/gaoptout, and read how Google handles this data at policies.google.com/privacy. For players in the EU and UK, this consent is the legal basis we rely on for analytics cookies.</p>
<h4>Contact</h4>
<p>For anything about your privacy or this policy, ${LEGAL_REACH}.</p>
<h4>Security</h4>
<p>We limit who can change data with access rules, run honeypots and filters to block bots and abuse, and support two-step sign-in, but no online service is perfectly secure. Never share personal information in chat or on your profile.</p>
<h4>Changes</h4>
<p>If we change this policy in an important way, we'll ask you to accept it again before you keep playing.</p>`},
rules:{t:'Community Rules',h:`
<p>Blokburst is for building and playing together. These rules apply everywhere: chat, usernames, avatars, profiles, experiences, models, groups and comments.</p>
<ol>
<li><b>Be kind.</b> No bullying, harassment, threats or hate based on who someone is.</li>
<li><b>Keep it family-friendly.</b> No sexual, graphic, violent or disturbing content.</li>
<li><b>Protect personal info.</b> Never share or ask for real names, addresses, phone numbers, photos, schools or accounts on other apps.</li>
<li><b>Nothing illegal.</b> No illegal content or activity, and nothing that puts anyone in danger.</li>
<li><b>No scams or spam.</b> No fake giveaways, advertising, or offers to buy or sell Bloks.</li>
<li><b>Play fair.</b> Don't cheat, exploit bugs or ruin experiences for others.</li>
<li><b>Respect creators.</b> Only publish things you made or have permission to use.</li>
<li><b>One account, one person.</b> Don't use other accounts to get around a suspension, ban or block.</li>
</ol>
<p class="lg-muted">Breaking these rules can lead to content removal, chat restrictions, warnings, suspensions or a permanent ban. Each suspension or ban can be appealed once.</p>`},
safety:{t:'Safety and reporting',h:`
<p><b>If someone is in immediate danger, contact your local emergency services (911 in the US) right away.</b></p>
<h4>Reporting in Blokburst</h4>
<p>Use the Report button on a player's profile, a chat message, a comment, an experience, a model or a group. Moderators review every report. You can also block a player so you no longer see their chat.</p>
<h4>Report a concern</h4>
<p>Use this for illegal content, a child or anyone at risk, threats, copyright complaints, privacy or data requests, or anything that doesn't fit a normal report.</p>
<p><button class="btn btn-primary" id="lgConcern">Report a concern</button></p>
<h4>Child safety</h4>
<p>We remove content that sexualises or endangers children and ban the accounts involved. In the US you can also report child exploitation to the NCMEC CyberTipline at report.cybertip.org.</p>
<h4>Staying safe</h4>
<ul><li>Never share personal information or agree to move to another app with someone you met here.</li><li>Nobody can give you free Bloks. Offers like that are scams.</li><li>If something makes you uncomfortable, block, report and tell a trusted adult.</li></ul>`},
accessibility:{t:'Accessibility',h:`
<p>We want Blokburst to work for as many people as possible, including players who use a screen reader, keyboard navigation, screen magnification or other assistive technology.</p>
<h4>What we aim for</h4>
<p>Our website pages, the home page, the sign-in and account pages and these legal pages, are built to meet the Web Content Accessibility Guidelines (WCAG) 2.1 at level AA. In practice that means text alternatives for images, clear labels on every form field, readable colour contrast, a visible keyboard focus on links and buttons, and respecting your device's reduced-motion and text-size settings.</p>
<h4>Where we still fall short</h4>
<p>Building in the studio and playing games in 3D rely on a visual canvas and a mouse or touch, and are not yet fully usable with a screen reader or by keyboard alone. We would rather be honest about this than pretend otherwise, and we are working to improve it. If a part of Blokburst is getting in your way, tell us and we will help you find another way to do what you need.</p>
<h4>Telling us about a problem</h4>
<p>If you hit an accessibility barrier, or you need something in a different format, ${LEGAL_REACH}. Please describe the page or feature and what went wrong. We aim to reply within a few days and to fix problems as soon as we can.</p>
<p class="lg-muted">This statement sets out our goals and what we are working on. It is not a promise that every page is free of problems, and we review it as the site changes.</p>`}
};
