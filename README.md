# Auto vlog maker

A static web app that turns photos and clips into a vlog, entirely in the browser:

- Orders media by the time it was taken (photo EXIF, MP4 creation time)
- Styles, transitions, colour looks, date stamps, day cards
- Built-in music generated in the app (copyright-free), beat-synced cuts
- Auto subtitles with Whisper tiny, running on the device (model downloads once from Hugging Face)
- Auto-pick: hides blurry photos and near-duplicates
- MP4 export (WebCodecs + mp4-muxer), YouTube thumbnail, share to Instagram / YouTube
- Projects saved in the browser (IndexedDB)

Nothing is uploaded. No build step: deploy the folder as-is (Vercel, framework "Other").
