# Precision Residential Construction

[![Site checks](https://github.com/stefan-mcf/precision-residential-construction/actions/workflows/validate.yml/badge.svg)](https://github.com/stefan-mcf/precision-residential-construction/actions/workflows/validate.yml)

**Residential building website and quote enquiries on Cloudflare Pages**

Precision Residential Construction is a Geelong builder. Homeowners can compare completed projects, check which services are available and request a quote by phone, email or an online form.

The paid project included site design and development, the launch on Cloudflare Pages and a quote workflow in n8n. During [commissioning](docs/delivery.md#commissioning), **the owner received a labelled test enquiry and replied directly**.

[Client website](https://prconstruction.au/) · [Quote requests](#quote-requests) · [Delivery notes](docs/delivery.md) · [Local checks](#local-checks)

![Desktop homepage with a photograph of the builder’s work and links to request a quote or call the builder.](assets/website-homepage.png)

The [mobile layout](assets/website-mobile.png) keeps the quote link in reach while visitors browse six services, an [exterior renovation](assets/website-before-after.png) and the [project gallery](assets/website-projects.png). Phone and email links let visitors contact the builder even when the form is unavailable.

## Quote requests

A homeowner can describe the job, specify a suburb and timeframe, then ask for a call, text or email. Anyone unsure which service to request can select “Other / Not sure”.

![Blank quote form with contact details, service type, timeframe, preferred reply method and space to describe the project.](assets/website-quote-form.png)

| Stage | Behaviour | Evidence |
| :--- | :--- | :--- |
| **Contact details** | The form requires a phone number for every enquiry. Selecting email as the reply method also requires an address. | [Browser checks](tests/site.spec.mjs) |
| **Submission** | On the production domain, the browser posts eight customer fields and three source fields as JSON. It clears the form only when the HTTP request succeeds and n8n acknowledges it. | [Form and submit handler](site/index.html) |
| **Owner notification** | At launch, n8n recorded the enquiry and sent the builder an internal email through Zoho Mail. | [Commissioning record](docs/delivery.md#commissioning) |

The browser disables the send button while it waits. If a request times out, n8n may already have recorded it. The form keeps the visitor’s details and suggests calling or emailing the builder before sending a second enquiry.

## Local checks

This copy includes changes to the [tablet layout](docs/delivery.md#website-layout) and [form validation](docs/delivery.md#quote-form) made after launch. The form sends enquiries only when the page runs at `https://prconstruction.au`.

Open the local `site/index.html` in a browser. Enter sample details, choose **Email** as the reply method and leave the address blank. Select **Check Enquiry**. The form should flag the missing address. Enter `test@example.invalid` and try again. The preview should confirm that no enquiry was sent.

With Node.js 24 and npm, run the [static checks](scripts/validate-site.mjs) without installing packages.

```sh
npm run validate
```

The validator checks metadata, section links and image descriptions. A successful run reports 11 quote fields, 11 images and 11 assets.

For the full suite, install the locked dependencies and Chromium, then run both sets of checks.

```sh
npm ci
npx playwright install chromium
npm test
```

Chromium runs offline with local files, synthetic enquiries and simulated responses. The tests check the quote link at 12 screen widths, keyboard navigation, contact options without JavaScript and recovery after a failed request. No enquiry reaches the builder.

[Evidence and publication permissions](docs/evidence.md) · [Project case study](https://smsystems.au/work/precision-residential-construction/)
