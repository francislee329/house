# Data Sources

## Primary Sources

### Centanet (中原地產)
- **URL**: https://hk.centanet.com
- **Data**: Current listings, transaction history, estate info
- **Method**: HTTP scraping of public JSON endpoints
- **Fallback**: Generated sample data based on known market prices

### Centaline Centadata (中原數據)
- **URL**: https://hk.centanet.com/CCI
- **Data**: CCL (中原城市領先指數) and CCI (中原城市大型屋苑領先指數) property price indices
- **Scraper**: `src/scrapers/centadata.py`
- **Method**: HTTP scraping of index pages + synthetic historical data generation
- **Includes**: Regional breakdowns (Hong Kong, Kowloon, NT East, NT West) and unit size categories
- **New Properties**: Also scrapes 一手樓 (new development) listings from Centanet, including 2-room PSF from detail page transaction tables

### District Peer Estate Scraping
- **Data**: Top 3 estates by avg PSF for districts not in the database (e.g. 紅磡, 旺角, 柴灣)
- **Scraper**: `_scrape_district_peer_estates()` in `src/api/main.py`
- **Method**: Parses `a.property-text` cards from Centanet listing pages, extracts PSF from `.area-price` elements
- **Use Case**: Fallback for new properties whose district doesn't match any tracked estate

### 28Hse (香港屋網)
- **URL**: https://www.28hse.com
- **Data**: Current listings, valuations, recent transactions
- **Method**: HTTP scraping of public pages
- **Fallback**: Generated sample data

### Land Registry (土地註冊處)
- **URL**: https://data.gov.hk
- **Data**: Official transaction records, monthly statistics
- **Method**: CSV download from open data portal
- **Note**: Free and legal, no scraping required

## Estate Metadata

Manually compiled from public sources:

| Field | Source |
|-------|--------|
| MTR station + walk time | Google Maps / MTR website |
| School net | Education Bureau |
| Building age | Rating & Valuation Department |
| Developer | Property registry |
| Facilities | Estate management websites |
| Rental rates | 28Hse rental listings |

## Data Freshness

| Data | Update Frequency |
|------|-----------------|
| Listings | On scraper run |
| Transactions | On scraper run |
| Price history | Monthly |
| Property index (CCL/CCI) | Weekly (synthetic from current values) |
| New properties | On scraper run |
| Estate metadata | Manual (rarely changes) |

## Sample Data

When live scraping fails, the system generates realistic sample data based on:

- Known average prices per sqft for each estate
- Historical price ranges
- Typical unit sizes and room configurations
- Realistic transaction volumes
