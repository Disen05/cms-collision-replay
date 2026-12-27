# CMS collision replay

An interactive 3D page that plays back 200 real proton collisions recorded by CMS in 2016.

Open it here: https://disen05.github.io/cms-collision-replay/

## What you can do

- Play a collision and watch the muons cross the detector.
- Click any part of the detector or the collision to see what it is.
- Zoom from the detector down to the quarks inside the protons.
- Pick a collision by its mass on the ruler at the bottom.
- Follow 200 events through seven Z → μμ cuts. 39 survive.
- Open your own CMS NanoAOD `.root` file and watch its collisions. Drop it on the page. It is read on your computer and is not uploaded.
- Search for a collision by its event number.
- Hide or minimise the controls, and save a picture of what is on the screen.
- Open the particle guide: a demo that sends eight particles through CMS, shows what each layer notices, and says which of them the real files hold.
- Click anything to see whether it was measured, calculated, estimated, random or drawn.

## What is real and what is drawn

The momentum, direction and charge of each particle come from the data. The curved paths are calculated from those numbers and a 3.8 T field. Everything inside the protons is a drawing based on theory, because no detector sees it. The page also has a small toy simulation, which is labelled as simulated.

39 events are enough to see a peak. They are too few to measure the Z mass.

## Run it on your computer

    python3 -m http.server

Then open http://localhost:8000. It needs internet for three.js and the fonts.

## Credits

- Events: CMS Collaboration, SingleMuon primary dataset in NANOAOD format from RunG of 2016, CERN Open Data Portal, DOI 10.7483/OPENDATA.CMS.DM27.QUP0 (CC0).
- Chamber and module positions: iSpy WebGL by CMS outreach (MIT, see THIRD_PARTY.txt).
- Reading ROOT files: JSROOT (MIT, see THIRD_PARTY.txt).
- Inspired by the CMS, JUNO and TRIDENT event displays linked on the page.

This is an educational page. It is not an official CMS product, and CMS and CERN do not endorse it.
