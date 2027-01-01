# Data for Penny Aisle

What changes slowly: refreshed twice a month by the "Refresh stores and averages" job on `main`, and the store ads every week by the "Refresh store ads" job. Each replaces this branch's one commit.

- `stores.json`: supermarkets and other stores that sell groceries in the US, one per line: id, name, latitude, longitude, street, city, ZIP code, state. The id is OpenStreetMap's: `n` for a node, `w` for a way, `r` for a relation. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
- `corners.json`: for stores without an address there, the nearest corner or road, worked out from OpenStreetMap's roads. Same credit and license.
- `averages.json`: average prices by region from the [US Bureau of Labor Statistics](https://www.bls.gov/cpi/factsheets/average-prices.htm). Public domain.
- `adverts.json`: what supermarkets advertise everyday items for, by region: average in cents, for how many ounces, fluid ounces or pieces, lowest, highest, number of ads, and the last day they run. Worked out from the weekly [retail reports](https://www.ams.usda.gov/market-news/retail) of the US Department of Agriculture. Public domain.
- `checked.txt`: the day the stores and averages were last refreshed.
