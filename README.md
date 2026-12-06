# GD proxy on Render

CORS proxy for the Geometry Dash web port: `GET/POST /?url=<full target url>`.
Only boomlings.com, the GD CDNs, Newgrounds and a few song hosts are allowed.

Deploy: render.com -> New -> Blueprint -> pick this repo (render.yaml sets everything up).
The free plan sleeps after 15 minutes without traffic, so the first request after a pause takes about 30 seconds.
