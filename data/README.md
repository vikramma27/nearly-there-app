# Live places and roads

Nearly There shows places, travel times and directions from open map data. This folder keeps them current, without a server and without cost.

About every two hours the workflow [Live data](../.github/workflows/live.yml):

1. takes the newest changes of OpenStreetMap (a whole extract once a day, the hourly changes in between),
2. builds the places, the roads for travel times and the roads for directions anew,
3. compares the places with a second, independent list (Overture Maps),
4. compares everything with what is published now (`gate.py`) and drives over the new roads with the app's own code (`check.jar`),
5. publishes the files in the release [live](https://github.com/vikramma27/nearly-there-app/releases/tag/live) and beside the web page (`live/`, by the workflow [Page](../.github/workflows/pages.yml)), and names them in [live.json](../live.json).

Two clocks start it: GitHub's own timer, which drops many starting times, and the workflow [Clock](../.github/workflows/clock.yml), which looks once an hour. When the data is still new, it ends at once.

The app asks the web page first and the release second, because some networks in India do not reach every server of the release files.

If a step fails or something looks wrong, nothing is published and the last good data stays. The app says how old its data is.

| File | What it does |
|---|---|
| `area.py` | The border of Tamil Nadu, and the area that is cut out |
| `venues.py` | Places from the map. Closed ones are left out |
| `checked.py`, `checked/` | Places that were checked against a public page. The label ends after a year, or when the name on the map changes |
| `second.py` | Marks places that the second list knows too, and removes those it knows to be closed for good |
| `roads.py` | Roads for travel times |
| `guide.py` | Roads for directions, in squares of about 11 km |
| `forks.py` | Real forks at flyovers, with which the directions are tested |
| `gate.py` | Stops when too much has changed at once |
| `check.jar` | The app's own code. It plans trips on the old and the new roads and compares them |
| `publish.py` | Uploads the files, and deletes those older than three days |

Something wrong on the map? Anyone can correct it at [openstreetmap.org](https://www.openstreetmap.org/fixthemap). The app has it a few hours later.

Data: © OpenStreetMap contributors, [ODbL](https://opendatacommons.org/licenses/odbl/). Second list: [Overture Maps Foundation](https://overturemaps.org/), overturemaps.org.
