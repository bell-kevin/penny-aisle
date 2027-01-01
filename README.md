# Penny Aisle

Use it here: <https://bell-kevin.github.io/penny-aisle/>

Which store near you is cheapest, for one grocery item or your whole cart? Think of the signs outside gas stations, but for eggs, milk and everything else on your list.

It runs in the browser on any phone, tablet or computer. There's nothing to install, no account, no ads and no tracking, and it's free and open source.

<p>
  <img src="docs/items.png" width="32%" alt="A list of groceries, each with its cheapest price nearby on a yellow shelf tag">
  <img src="docs/item.png" width="32%" alt="Ground coffee at seven stores, sorted by price per ounce, with the cheapest in yellow">
  <img src="docs/cart.png" width="32%" alt="A breakfast cart added up at each store: $36.05 at the cheapest, or $25.76 in two stops">
</p>

Real prices around Mountain View, California, in December 2026. Most towns start with official averages only, until somebody adds prices there.

## How to use it

1. **Say where you are.** Tap "Use my location", or type a ZIP code. The app lists the grocery stores near you, with the street, or the nearest corner if the map has no address.
2. **Look up an item.** Each store's price looks like the tag on its shelf, with the unit price on the left. The yellow one is the cheapest.
3. **Fill a cart.** Start from a ready-made one, such as Taco night, or build your own. The app adds up the whole cart at every store, and says when two stops beat one.
4. **Add prices.** Take a picture of your receipt, check the short list, and save. Or type `eggs 2.97`, `milk 3.49` and so on, or scan a barcode. You see right away whether a price is any good.

You can keep several carts, and send one to somebody as a link.

## Where the prices come from

Every price is one that somebody saw in a store. Nothing is made up, and nothing is copied from store websites. Each tag says who saw it and when.

| Source | What it is | How well it covers the US |
| --- | --- | --- |
| You | Prices you add. They stay on your phone unless you share them. | Your own stores, from the first day |
| Shoppers | Prices other people using Penny Aisle chose to share | Starts at zero and grows with use |
| [Open Prices](https://prices.openfoodfacts.org) | Open Food Facts' public price database, downloaded daily | About 52,000 prices in December 2026, but 86% of them are in California and most towns have none |
| [Average prices](https://www.bls.gov/cpi/factsheets/average-prices.htm) | Official monthly averages from the US Bureau of Labor Statistics | 33 of the 112 everyday items, by region where the region has one |
| [Store ads](https://www.ams.usda.gov/market-news/retail) | What supermarkets advertise, averaged every week by the US Department of Agriculture | 37 of the 112 everyday items: meat, eggs, dairy and produce, in eight regions |

The averages are never shown as a store's price. They answer a different question, "is this a good price?", or "what does a cart like this usually cost?", and that works in any town, even if you are the only one there using the app.

The store ads come as PDF files. `scripts/update-adverts.ts` reads the numbers by where they stand on the page, then adds up the regions and compares them with the report's own figures for the whole country. If those don't agree, the report isn't used. An item shows its region's average only when at least 20 ads there have it, and otherwise the whole country's. The figures are for ordinary fresh food, and milk is milk of any fat content.

### Why not the stores' own websites or apps?

Their terms don't allow it. Kroger, for one, has a free interface for developers, but its terms (read in December 2026) don't allow keeping the prices or showing them publicly.

### Receipts

<img src="docs/receipt.png" width="32%" alt="The list read from a made-up receipt: the store, the day, one question about a size, and eight items that are ready">

Your phone reads the picture itself: the store, the date, and every item with its price. The picture never leaves it. The first time, the browser downloads the reader (26 MB, once); after that it works without a signal. A long receipt can be taken in two or three parts.

- **The receipt checks the reading.** When the prices add up to the subtotal that's printed on it, they were read right. When they don't, the app says so, and shows each row of the picture next to the price it read.
- **It asks instead of guessing.** Receipts shorten names ("GV WHL MLK 1G") and often leave out the size. When the app isn't sure what something is or how big it is, it asks, and remembers the answer for next time. A question you skip is left out.
- **Only everyday items can be shared.** Everything else on the receipt stays on your phone, under its printed name. Your name, member number, card number, the cashier and the time of day aren't kept at all.

It was tried on real receipts from Walmart, Target, Trader Joe's and others, and on made-up ones laid out like those of Costco, Kroger stores and WinCo. Clear pictures read well. Faded print and deep folds lose rows, and it says when that happens.

## What counts as cheapest

- One item is compared by unit price, so a gallon and a half gallon compare fairly.
- A cart is compared by what you'd pay for at least the amount you want. If a store only has half gallons, a gallon costs two of them.
- **A cart with gaps never wins.** A store can only be the cheapest when it has a current price for everything in the cart that any store here has a price for, and at least one other store does too. Gaps are filled with a guess, and the total then says "about": an older price from that store, the middle price of the stores nearby, or the official average, in that order.
- Prices count as current for 90 days. After that they are only a guess, and after a year they are gone. Sale prices last 14 days.
- A price far below normal that only one stranger reported is shown, but can't be the cheapest until a second shopper reports it.

## How prices are shared

There is no server behind this site and no database to pay for. Shared prices are small signed notes on public [Nostr](https://nostr.com) relays, which take notes from anyone for free. Every phone reads them from several relays and checks each one itself.

- A note holds the store's OpenStreetMap id, the item's id or barcode, the size, the price and the day. It has no free text, so there is nothing rude to show and nothing to moderate.
- Every price gets a throwaway key of its own and a time picked at random from the last twelve hours, and a receipt's prices go out in no order. So nothing in the notes says which of them came from the same receipt or the same person. It isn't perfect: the relays see your internet address, as any website can, and which notes arrive together, and in a town where only one person shares, anybody could guess.
- A note is ignored unless its signature is right, its store really is in that place, its price is possible, and it shows a bit of computing work, which slows down flooding.
- Notes ask to be deleted after 180 days. Removing a shared price asks the relays to drop it at once.

None of that stops a determined person from posting wrong prices. The rules above are there so that one wrong price does little harm. If the relays are gone one day, everything else keeps working, and the list of relays is one line in [`src/lib/relays.ts`](src/lib/relays.ts).

## Privacy and offline

Your carts, prices and place are saved in your browser and never leave it, except the prices you choose to share. The browser asks for your location only when you tap the button, and the app rounds it to about half a mile. Once you've allowed it, the app looks again when you come back, so the stores are the ones around you. The store list is part of the site, and shared prices are asked for by the area, more than 50 miles across, so nobody gets your exact spot. Scanning an unknown barcode asks Open Food Facts what it is; the camera picture stays on the phone. Pictures of receipts are read on the phone too, and forgotten as soon as you save or throw away the list.

After the first visit the app opens without a signal, with the prices it last saw. Clearing the browser's data for the site clears your prices too, so there's a backup file under "How prices get here".

## Running it yourself

You need Node.js 22.18 or newer.

```bash
npm ci          # install exactly what package-lock.json lists
npm test        # run the tests

# The data: stores, averages and store ads from the "data" branch, prices from Open Prices
git fetch origin data && git worktree add data origin/data
node scripts/build-data.ts

npm run dev     # start a local server with live reload
npm run build   # type check, then build the site into dist/
```

Every push to `main` runs the tests and the build, then publishes the site to GitHub Pages. It is also published once a day, with the newest prices. Twice a month another job refreshes the store list and the averages, and another looks for new store ads on Mondays, Fridays and Saturdays.

### How the code is laid out

- `src/engine`: the rules, with no browser code. `cart.ts` compares carts, `street.ts` names streets and corners, `prices.ts` decides what counts as current, `catalog.ts` lists the everyday items, `match.ts` recognizes barcoded products, `units.ts` reads sizes, and `post.ts` writes and checks shared prices. `adverts.ts` reads the weekly reports on store ads, `receipt.ts` turns rows of print into items and prices, `receipt-names.ts` works out what the short names mean, and `receipt-store.ts` which store it was.
- `src/reader`: finds and reads the print in a picture, in a worker so the page stays smooth. Its [models](src/reader/models/README.md) came from PaddleOCR.
- `src/lib`: what's saved on the phone, the data for your area, the relays, the scanner.
- `src/components`: one file per screen.
- `scripts`: builds the data files.
- `src/sw.js`: the offline copy. The build fills in its file list.
- `tests`: run with Node's built-in test runner.

Built with React, TypeScript and Vite.

## Contributing

Bug reports and pull requests are welcome, and so are prices: share them in the app, or add them to [Open Prices](https://prices.openfoodfacts.org), which this site reads every day. Please run `npm run lint`, `npm test` and `npm run build` before you open a pull request. Prices from store websites, apps or flyers can't be accepted.

## License

Penny Aisle is free software: you can redistribute it and change it under the terms of the [GNU Affero General Public License](LICENSE), version 3 or, if you prefer, any later version. It comes with no warranty. If you run a changed version as a website, the license asks you to offer its source code to the people who use it.

The data has its own terms. Store locations are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), and prices are from [Open Prices](https://prices.openfoodfacts.org) by Open Food Facts. Both are under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/), and so are the data files this site builds from them and the prices shared in the app. The averages, the store ads (US Department of Agriculture, Agricultural Marketing Service) and the ZIP code locations are US government data in the public domain. The food pictures are [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) by Microsoft (MIT license), and the typeface is [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL Open Font License). Receipts are read with models from [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) (Apache License 2.0) running on [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT license).
