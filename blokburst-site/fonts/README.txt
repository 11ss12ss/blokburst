Self-hosted fonts for Blokburst (GDPR-friendly)
================================================

This folder holds the website's fonts so they load from your own domain
instead of Google's servers. Serving them from Google would send every
visitor's IP address to Google without consent, which is the thing the
EU court rulings on Google Fonts are about. Served from here, nothing
about your visitors ever reaches Google for fonts.

The files are NOT in this download yet, because the environment that set
this up had no internet access. Get them with one command, on any
computer with internet:

    python3 tools/get_fonts.py

That downloads Inter (400/500/600/700) and Space Grotesk (500/600/700)
as .woff2 files into this folder. css/fonts.css already points at these
exact filenames, so the moment the files are here, the site uses them.

Then commit this fonts/ folder and deploy as usual.

(The fonts are Inter and Space Grotesk, both under the SIL Open Font
License, which permits self-hosting.)
