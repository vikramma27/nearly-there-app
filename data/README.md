# Live places and roads

Nearly There shows places, travel times and directions from open map data. This folder keeps them current, without a server and without cost.

About every two hours the workflow [Live data](../.github/workflows/live.yml):

1. takes the newest changes of OpenStreetMap (a whole extract once a day, the hourly changes in between),
2. builds the places, the roads for travel times and the roads for directions anew,
3. compares the places with a second, independent list (Overture Maps),
4. makes the big list of places and the list of petrol stations from the map, the second list, the brands' own shop finders and the places' own websites,
5. compares everything with what is published now (`gate.py`) and drives over the new roads with the app's own code (`check.jar`),
6. publishes the files in the release [live](https://github.com/vikramma27/nearly-there-app/releases/tag/live) and beside the web page (`live/`, by the workflow [Page](../.github/workflows/pages.yml)), and names them in [live.json](../live.json).

Two clocks start it: GitHub's own timer, which drops many starting times, and the workflow [Clock](../.github/workflows/clock.yml), which looks once an hour. When the data is still new, it ends at once.

The app asks the web page first and the release second, because some networks in India do not reach every server of the release files.

If a step fails or something looks wrong, nothing is published and the last good data stays. If only the big list or the petrol stations have a problem, these two files stay as they were and the rest is published. The app says how old its data is.

| File | What it does |
|---|---|
| `area.py` | The border of Tamil Nadu, and the area that is cut out |
| `venues.py` | Places from the map. Closed ones are left out |
| `checked.py`, `checked/` | Places that were checked against a public page. The label ends after a year, or when the name on the map changes |
| `second.py` | Marks places that the second list knows too, and removes those it knows to be closed for good |
| `streets.py` | Names of all streets and quarters, to see whether an address fits to its position |
| `brands.py` | Shop finders of brands, as All the Places collects them |
| `web.py` | Reads the places' own websites, politely: robots.txt counts, one page for a place, at most one request a second for a server, again only after two weeks |
| `details.py`, `hours.py` | Read telephone numbers, addresses, prices and opening hours. What is not clear is left out |
| `places.py` | Makes the big list and the petrol stations |
| `roads.py` | Roads for travel times |
| `guide.py` | Roads for directions, in squares of about 11 km |
| `forks.py` | Real forks at flyovers, with which the directions are tested |
| `gate.py` | Stops when too much has changed at once |
| `check.jar` | The app's own code. It plans trips on the old and the new roads and compares them |
| `publish.py` | Uploads the files, and deletes those older than three days |

## The big list: `places.json`

It has every place of `venues.json` with the same number, and more. A key is only there when somebody says so; nothing is guessed.

| Key | Meaning |
|---|---|
| `id` | `n…`, `w…`, `r…` from OpenStreetMap; `o…` from another list |
| `c`, `n`, `ta`, `lat`, `lon`, `a` | Kind, name, Tamil name, position, address |
| `h` | Opening hours |
| `hs`, `hd` | Where the hours come from, when it is not the map: `b` the brand's shop finder, `w` the place's own website, `c` an official page that was checked by hand; and the day they were read |
| `t`, `d` | 1: checked on a public page, and the day |
| `s` | 1: two lists know it, or the brand itself |
| `o` | 1: OpenStreetMap does not have it |
| `e` | When somebody last changed it on the map |
| `q`, `w`, `b` | Telephone (`+91…`, or `1800…` as it is dialled), own website, brand |
| `k` | Kinds of food or drink, as in OpenStreetMap: `indian;biryani` |
| `g` | 2: purely vegetarian, 1: also vegetarian |
| `f`, `fc` | Entrance: 0 free, 1 costs something; and the price as the map has it |
| `p` | 1 to 4, for ₹ to ₹₹₹₹, from the own website |
| `rn` | Lowest and highest price of a night in rupees, from the own website |
| `r` | Lowest and highest price for one person in rupees, only when the own website says it like that |
| `i` | Lowest and highest price of single things on the menu in rupees, from the own website. Not what a visit costs |
| `rd` | The day when the prices were read |

A place that OpenStreetMap does not have is only taken in when the other list is sure of it, it is not closed, it has a name and an address, the street or quarter of the address is really there, and nothing like it is near by. Rooms that are only sold online, homes, firms and services stay out. Where a brand has its own shop finder, only the shops in there count.

## Petrol stations: `fuel.json`

`id` (`f…`), `n` name, `b` brand, `lat`, `lon`, and when known `a`, `ta`, `h`, `hs`, `hd`, `q`, `e`, `o` as above. `s` 1: two lists know it, or the brand itself. Pumps of firms, and stations with only gas or only charging, are left out as far as the lists say so.

Something wrong on the map? Anyone can correct it at [openstreetmap.org](https://www.openstreetmap.org/fixthemap). The app has it a few hours later.

Data: © OpenStreetMap contributors, [ODbL](https://opendatacommons.org/licenses/odbl/). Second list: [Overture Maps Foundation](https://overturemaps.org/), overturemaps.org, with data from Meta, Microsoft, PinMeTo, Uberall and others under [CDLA Permissive 2.0](https://cdla.dev/permissive-2-0/). Shop finders: [All the Places](https://www.alltheplaces.xyz/), CC0. The lists here are under the ODbL as well.
