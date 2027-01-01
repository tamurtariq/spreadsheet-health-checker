---
title: "How to map CSV columns to an import template"
description: "Turn a contact export into a CRM import CSV. Rename fields, add a fixed stage and trace a missing email back to the original row."
pubDate: 2027-01-01
author: "FOVIQ Tools"
heroImage: "/share/mapping.png"
tags: ["csv", "crm", "field mapping"]
---

# How to map CSV columns to an import template

Use the destination header as the output order. For each destination field, pick a source column, supply a constant or deliberately leave it blank. Mark mandatory fields before generating the file. Keep a separate list of rejected rows so you can correct them without importing the same contacts twice.

[Download the source, template and expected CSV](/examples/mapper.zip) and open the [CSV Column Mapper](/csv-column-mapper). You can also select **Try an example** to load these exact records.

## Which fields go where?

The source contains Name, Email and Source. The destination requires Email, Full name and Stage in that order. It has no column for the marketing source. A header-only template is enough.

| Destination | Value to use | Check |
| --- | --- | --- |
| Email | Email column | Required for this example |
| Full name | Name column | Keep the original spelling |
| Stage | Fixed value of Lead | Same for each exported row |

Before continuing, confirm the omitted Source field is intentional. If you need its values later, retain the original export. A blank field can clear existing data in some import workflows. Check how the destination handles empty values before updating live records.

## Why are only two of three contacts included?

Jay and Alex have email addresses. Kim’s email is blank. When you select **Prepare import**, the output CSV contains two contacts and the row report accounts for all three.

| Source record | Name | Output record | Result |
| --- | --- | --- | --- |
| 1 | Jay | 1 | Included |
| 2 | Kim | — | Email missing |
| 3 | Alex | 2 | Included |

The output begins with this header and contains no review columns.

```csv
Email,Full name,Stage
jay@example.com,Jay,Lead
alex@example.com,Alex,Lead
```

Record numbers count data rows after the header. Output record 2 belongs to Alex. Use **source record 2** to correct Kim. Compare the download to expected.csv and verify that the number included plus the number held back equals the original count.

## What should I verify before a live import?

A value can be present and still be wrong. Check email syntax, permitted stage names and the destination’s unique identifiers. For HubSpot, [review potential overwrites](/hubspot-import-checker). If you have already imported the two valid records, isolate corrected records before running a second batch.

Keep a before export, the approved updates and a fresh export after the import. [Match those files by ID](/blog/comparing-spreadsheet-versions) to catch changes that a field presence check cannot detect.

[See all reproducible CSV examples](/csv-examples)
