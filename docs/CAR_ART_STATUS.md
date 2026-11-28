# Car art status (/cartown-hd)

Checked 2026-11-27 after the full download from cartown.fbgamesweb.com and the part-zip rebuild.
Most cars now use real art. These are the exceptions.

## Body only exists as a stand-in (borrowed from the mobile game Car Town Streets)

They render complete, but the art is not the original Car Town art. No real version exists on any source we have.

| id | car | checked in shop |
|---|---|---|
| 72 | 1997 Car Town Tow Truck | not in shop |
| 207 | 1993 Lamborghini LM002 | looks fine |
| 284 | 2006 Hummer H1 Alpha | looks fine |
| 304 | 2011 Land Rover Defender 110 | looks fine |
| 358 | 2012 Lamborghini Aventador LP 700-4 | looks fine |
| 1172 | 2008 Mazda Furai | looks fine |
| 1187 | 2010 Land Rover Range Rover | looks fine |
| 1286 | 2012 TOYOTA Camry #15 Clint Bowyer 5 Hour Energy | not in shop |
| 1451 | 2012 Mazda Mazdaspeed3 Race Edition | looks fine |
| 1458 | 2012 Jeep Wrangler Unlimited Polar Edition | looks fine |
| 1614 | 2013 McLaren MP4-12C Spider | not in shop |
| 1629 | 1992 Jaguar XJ220 | not in shop |

## Body drawn through the body-kit layer (no separate body file)

By design for these cars. The ones sold in the shop were checked and look fine.

| id | car | checked in shop |
|---|---|---|
| 39 | 1982 DMC DeLorean | looks fine |
| 42 | 1985 Lamborghini Countach | looks fine |
| 62 | 2008 Hummer H2 | looks fine |
| 251 | 2010 Chevrolet Camaro Indy 500® Pace Car | looks fine |
| 252 | 2010 Chevrolet Corvette Indy® Pace Car | looks fine |
| 261 | 1982 DMC DeLorean Time Machine | looks fine |
| 262 | 1982 DMC DeLorean Mr. Fusion Time Machine | looks fine |
| 411 | 2012 Lamborghini Sesto Elemento | looks fine |

## Not sold in the shop, so not previewed (event, prize, build and chassis cars)

Their files point to no body in some views. Several are intentional (bare chassis frames, IndyCar / Ecto-1 build stages); the rest need a look in a garage or prize screen.

| id | car | views without a body |
|---|---|---|
| 339 | 2011 Stock Car CHEVROLET Impala (Primer) | front |
| 341 | 2011 Stock Car FORD Fusion (Primer) | front |
| 379 | 2011 IndyCar Carbon Fiber | angle |
| 380 | 2011 IndyCar Build Car | angle, front, rear |
| 486 | 1941 Plymouth Deluxe Woody Wagon | angle, front, rear |
| 503 | 1997 Car Town Dog Wash Car | angle, front, rear |
| 506 | 1997 Car Town Fire Truck | angle, front, rear |
| 511 | 2011 Car Town Small Frame | angle, front, rear |
| 512 | 2011 Car Town Medium Frame | angle, front, rear |
| 513 | 2011 Car Town Large Frame | angle, front, rear |
| 514 | 2011 Car Town Truck Frame | angle, front, rear |
| 1248 | 1997 Cie Golden Dog Wash Truck | angle, front, rear |
| 1249 | 1997 Cie Golden Fire Truck | angle, front, rear |
| 1250 | 1997 Cie Golden Ice Cream Truck | angle, front, rear |
| 1251 | 1997 Cie Golden Taco Truck | angle, front, rear |
| 1347 | 2012 IndyCar Carbon Fiber Car | angle |
| 1348 | 2012 IndyCar Build Car | angle, front, rear |
| 1496 | 1932 Ford Deuce Truck | angle, front, rear |
| 1527 | 2013 Ford Desert Adventure Raptor | angle, front, rear |
| 1602 | 1975 RWB Stella 930 | angle, front, rear |
| 1606 | 1984 Ghostbusters Ecto-1 Chassis Frame | angle, front, rear |
| 1657 | 2004 Ford Bronco Concept Arctic Edition | angle, front, rear |

## No art at all (catalog entry only)

86 catalog cars have no art on any source (never on the CDN). They can't be shown; consider hiding them from the shop:

17 1968 Ford GT40, 248 2002 Ferrari Enzo, 310 2004 Ferrari 360 Challenge, 312 2010 Ferrari 458 Challenge, 427 1983 Lancia 037 Stradale, 1023 2008 Lamborghini Reventon, 1074 2008 Nissan Xterra, 1218 2009 Honda World Challenge Civic, 1252 2010 Dodge Viper ACR-X, 1276 2012 Jeep Grand Cherokee SRT8, 1326 2013 Hyundai Genesis Coupe, 1335 1956 BMW 507 Roadster, 1350 2012 NHRA Primer Funny Car, 1351 2012 Don Schumacher Racing Jack Beckham Valvoline NextGen Funny Car, 1352 2012 Don Schumacher Racing Johnny Gray Service Central Funny Car, 1353 2012 Don Schumacher Racing Matt Hagan Aaron's Mopar Funny Car, 1354 2012 Don Schumacher Racing Ron Capps NAPA AUTO PARTS Funny Car, 1391 2012 Ford Fiesta RS WRC, 1404 2011 Mazda Demio, 1405 2012 Military Honey Badger, 1408 2012 Military Bulldog, 1409 2012 Military Black Mamba, 1410 2012 Military Sidewinder, 1439 2012 Scion tC Race Edition, 1447 1972 Ford Gran Torino, 1448 2012 Vorsteiner GTRS 3, 1450 2012 Vorsteiner V-PT Grand Touring Sedan, 1452 1958 Ford X-2000, 1456 2012 Military Wolverine, 1457 2012 Military Arctic Fox, 1459 2012 Military Poseidon, 1460 2012 Military Arctic Mamba, 1464 2012 Pagani Zonda 760 RS, 1467 1984 Toyota Hilux, 1479 2010 Nissan Fairlady Z, 1493 1912 Ford Model T Buggy, 1494 2010 Lamborghini Murcielago LP650-4 Roadster, 1495 1964 Lincoln Continental Convertible, 1499 2009 Hammerhead Eagle-i Thrust, 1503 2006 Toyota Hilux, 1511 2012 Volvo S60 Polestar TTA, 1513 1932 Ford Deuce Highboy Convertible, 1519 2012 Kalitta Racing Alexis DeJoria Racing Funny Car, 1520 2012 Kalitta Racing Jeff Arend DHL Funny Car, 1526 2013 Sparco Desert Adventure Support Truck, 1529 2007 Ferrari FXX Evoluzione, 1533 1991 Mazda 787B, 1548 1965 Shelby Cobra 427 S/C, 1555 2003 Dodge Tomahawk, 1559 1970 Mazda RX500, 1566 2012 Jeep Mopar Mighty FC, 1588 2009 McLaren SLR Special Edition, 1607 1994 Chevrolet Caprice Classic Patrol Car, 1623 1968 Mazda Cosmo Sports, 1628 1959 Jaguar Mark II, 1631 1998 Honda Integra Type-R, 1641 2012 Car Town EX Run-Rudolph-Run, 1644 2012 Car Town EX Special Delivery Truck, 1656 2013 Ford F-450 Super Duty Arctic Van, 1662 1985 Lotus May's Camper Excel, 1663 1984 Toyota Clarkson's Toybota, 1664 2000 Fiat Clarkson's Polizia Coupe, 1677 1987 Buick Dom's GNX, 1678 1970 Chevy Dom's Chevelle SS 454, 1679 1969 Chevy Brian's Camaro, 1680 1971 Dodge Roman's Challenger R/T, 1681 1995 Honda Dom's Crews' Civic, 1682 2003 Mazda Neela's RX-8, 1683 2003 Nissan DK's 350Z, 1684 1995 VW Jesse's Jetta, 1691 2012 Dodge Dom's Charger SRT8, 1692 1969 Dodge Dom's Daytona Charger, 1694 1974 Ford Brian's Escort Mk1, 1695 1969 Ford Roman's Mustang, 1697 2013 Navistar Hobbs' MXT, 1698 2013 Shaw's Flip Car, 1699 2011 BMW Hobbs' M5, 1701 2013 Car Town EX Shopping Cart, 1704 1970 Dodge Dom's Golden Charger, 1705 1969 Dodge Dom's Golden Daytona Charger, 1706 2013 Car Town EX Rickshaw, 1722 2013 Lotus Shaw's Exige S, 1725 1969 Ferrari 365 GTS4/Daytona Spider, 1737 1975 Ferrari 312 T, 1739 1979 Ferrari 312 T4, 1752 2013 Car Town EX Festival Float

## Stock rims (wheels)

73 stock rims have no original art on any source (fbgamesweb, the old revival, CarTownAssetServer, the Internet Archive):
every copy is the same generated gold dummy. 69 cars use them as their stock rim.

`tools/cartown_hd/substitute_wheels.py` gives 33 of those rims (34 cars) the real rim of the closest same-make sibling
(match score >= 0.6, e.g. Aventador <- Aventador J, Dom's Charger SRT8 <- Charger SRT8), in `cartown_hd_overrides/` (HD only).
Run with `--dry` to see the full table. Checked in the shop: Aventador, Rusty Rat Rod, 1980 Corvette, Z4 GT3, Clubman S, Furai.

About 25 other rims are rebuilt from their real 64px thumbnail (original art, just low-res); they were left as they are.

The 7 shop cars without a close sibling got a hand-picked real rim (`PICKS` in the script; matched to the car's own
thumbnail where it still shows the rims): LM002, Hummer H1 Alpha, Range Rover, Defender 110, Mitsubishi GTO,
Toyota Chaser, Mazdaspeed3 Race Edition.

Still dummy rims (not sold in the shop; no close sibling):

| id | car | rim | in shop |
|---|---|---|---|
| 1335 | 1956 BMW 507 Roadster | 3324 | |
| 1452 | 1958 Ford X-2000 | 3791 | |
| 1628 | 1959 Jaguar Mark II | 4456 | |
| 1495 | 1964 Lincoln Continental Convertible | 3938 | |
| 1548 | 1965 Shelby Cobra 427 S/C | 4158 | |
| 1594 | 1967 Honda S800 | 4331 | |
| 17 | 1968 Ford GT40 | 482 | |
| 1623 | 1968 Mazda Cosmo Sports | 4437 | |
| 1679 | 1969 Chevy Brian's Camaro | 4669 | |
| 1678 | 1970 Chevy Dom's Chevelle SS 454 | 4665 | |
| 1559 | 1970 Mazda RX500 | 4204 | |
| 1694 | 1974 Ford Brian's Escort Mk1 | 4728 | |
| 427 | 1983 Lancia 037 Stradale | 2549 | |
| 1606 | 1984 Ghostbusters Ecto-1 Chassis Frame | 4380 | |
| 1663 | 1984 Toyota Clarkson's Toybota | 4586 | |
| 1467 | 1984 Toyota Hilux | 3842 | |
| 1629 | 1992 Jaguar XJ220 | 4460 | |
| 1681 | 1995 Honda Dom's Crews' Civic | 4677 | |
| 1684 | 1995 VW Jesse's Jetta | 4689 | |
| 248 | 2002 Ferrari Enzo | 1489 | |
| 1503 | 2006 Toyota Hilux | 3968 | |
| 1074 | 2008 Nissan Xterra | 829 | |
| 1588 | 2009 McLaren SLR Special Edition | 4313 | |
| 1699 | 2011 BMW Hobbs' M5 | 4745 | |
| 1404 | 2011 Mazda Demio | 3598 | |
| 1276 | 2012 Jeep Grand Cherokee SRT8 | 3088 | |
| 1350 | 2012 NHRA Primer Funny Car | 3384 | |
| 1326 | 2013 Hyundai Genesis Coupe | 3289 | |

## Rim "other side" pictures (garage / road)

The garage and road draw a rim with `wheels/<id>_i_a` for cars facing one way and `<id>_i_b` for cars facing the
other way. Only 4 real `i_b` files survive; the rest were generated (blurry thumbnail crop or gold dummy), so cars
facing that way showed wrong rims (RX-3 Race Edition, 1997 Fire Truck). The real pairs show `i_b` has the same
tilt as `i_a`, so `tools/cartown_hd/fix_wheel_other_side.py` copies the real `i_a` into `i_b` for 601 rims
(HD only, `cartown_hd_overrides/`). Run it again after `substitute_wheels.py`. 57 rims have no real side art at all.

## Rims facing backwards (fixed 2026-11-29)

825 rims that the engine's rims add-on rebuilds now have real art in the mirror/overrides; the add-on's slant turned
them backwards (RX-3 Race Edition, Dom's RX-7, Fire Truck). Engine patch `real-rims-over-recovered` loads the real
art for those instead. The other 116 table rims only have placeholder art and keep the add-on's version.
