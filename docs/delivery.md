# Website delivery

Precision Residential Construction commissioned a site for homeowners in and around Geelong. The work covered discovery, page structure, design, implementation, launch and the quote workflow. The [page](../site/index.html) uses HTML, CSS and JavaScript with [local project photography](../site/assets/). It needs no build step.

## Commissioning

Cloudflare Pages served the site over HTTPS. DNS and redirects made the bare domain `prconstruction.au` the canonical address. The launch included Zoho Mail DNS and email authentication for the builder’s business email. The client paid the domain registration and third-party service fees directly.

One labelled quote request went through the production form. The n8n workflow recorded the enquiry and sent an internal notification through Zoho Mail. **The owner received the enquiry and replied directly.** The [public record](evidence.md) excludes the message and provider logs.

The [website source](../site/index.html) includes changes made after commissioning. The layout and form rules below describe the copy in this repository.

## Website layout

The page groups decking, framing, pergolas, renovations, cladding and exterior carpentry with examples of completed work. A [before-and-after comparison](../assets/website-before-after.png) shows the same exterior at two stages of the job.

At a width of 768 pixels, the original navigation pushed most of the quote button past the right edge of the screen. The revised header keeps the compact menu through 960 pixels. At 900 pixels the six services occupy three rows of two. Section links leave room for the fixed header so the quote heading stays visible after a jump.

With JavaScript disabled, visitors can still read the page and use the phone and email links. The enquiry form needs JavaScript to send a request.

## Quote form

The form uses the same eleven field names for each request, including optional fields left blank.

| Fields | Rules in the repository |
| :--- | :--- |
| `full_name`, `phone` | The form rejects blank names, including spaces alone. Phone numbers require 8 to 15 digits and may include a leading plus sign, spaces, parentheses, full stops or hyphens. |
| `preferred_contact_method`, `email` | Choose phone, SMS or email. An email address is compulsory for email replies. The browser checks the format of any address supplied. |
| `service_type`, `urgency` | Both are required. The form accepts “Other / Not sure” and includes a timeframe of three months or more. |
| `suburb`, `message` | The customer can add a location and describe the job. |
| `lead_source`, `page_variant`, `form_version` | The page supplies these values to identify which form sent the request. |

The [submit handler](../site/index.html) checks the page origin before contacting n8n. On `https://prconstruction.au` it sends a JSON request. All other origins stop after validation and display a preview notice.

The browser clears the form only if the HTTP response indicates success and the JSON body contains a positive `ok` value. If the service rejects the request, returns unreadable JSON or fails to respond within 15 seconds, the form keeps the visitor’s entries. It never retries automatically. A timeout leaves the result uncertain, so the error message asks the visitor to call or email before trying again.

The [browser tests](../tests/site.spec.mjs) run Chromium offline. Playwright serves the same local files for the preview and production addresses and intercepts the request before it leaves the browser. The [local checks](../README.md#local-checks) exercise both paths without testing the builder’s inbox.
