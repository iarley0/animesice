# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: Brazilian anime viewers who want to discover a title, follow its release schedule, watch dubbed or subtitled episodes, and rate what they watch. The core experience is discover → watch → rate and discuss.

Secondary: community members who publish in the feed, follow viewers, comment, and rate; collectors who reveal and organize anime cards; and staff who curate the catalog and shelves, manage the gacha, and moderate the community.

## Product Purpose

AnimesIce helps viewers decide what to watch and follow anime releases through a schedule-led catalog, then watch with low friction and participate through ratings and community features. A complementary gacha loop lets viewers reveal and collect anime cards and use related collection features.

Success means viewers can see what is airing and what is coming, start an episode, and return to rate, discuss, or collect. Quantitative success metrics have not been defined.

## Positioning

An anime aggregator organized as a transmission schedule: a live “No ar” signal, a calendar, and editorial shelves connect the catalog to what viewers can watch now and next.

## Operating Context

- Locale is Portuguese (pt-BR); copy, dates, and UX stay pt-BR.
- Viewers often use the product in the evening or at night; legibility in low-light conditions matters.
- Funding comes from ads and donations. There is no paywall or subscription.
- The frontend uses a separate backend service for catalog, account, community, and gacha features.

## Capabilities and Constraints

- Anime catalog, detail and episode pages, dubbed and subtitled playback, and synchronized watch-together rooms.
- Discovery through airing and editorial shelves, calendar, search, trending titles, latest episodes, and recent additions.
- Profiles, library, notifications, blog, ratings, comments, following, and community feed.
- Gacha: timed spins and card claims, collection and inventory, card upgrades and trade-up, market, crystals, cosmetics, and rewards. These are product features, not claims of monetary value or return.
- Staff tools for catalog management, moderation, users, episodes, orders, notifications, feedback, watchtower, and audit.
- Aggregator constraint: AnimesIce does not host video; it embeds or links to third-party, non-affiliated sources.
- Accessibility baseline includes keyboard focus indicators, a skip link, and reduced-motion support. No product-specific compliance standard has been confirmed.

## Brand Commitments

- The name “AnimesIce” is fixed.
- The crystal/ice mascot is a fixed brand asset; its treatment may evolve, but the mascot and name stay.
- Voice is editorial and broadcast-oriented, using terms such as “prateleira”, “sinal”, “no ar”, and “destaque”.

## Evidence on Hand

- Working product routes and components for anime discovery, playback, community, and gacha are present in `app/` and `src/components/`.
- Current brand assets include `public/images/animesice-mascot.svg`, the logo files in `public/images/`, and the favicon set in `public/icons/`.
- No testimonials, customer stories, benchmarks, or quantitative success metrics have been confirmed. Future work must not fabricate them.

## Product Principles

1. Schedule first: help viewers understand what is airing and what is coming, not just browse an undifferentiated catalog.
2. Reduce friction: make it easy to choose an episode and start watching.
3. Be clear about the aggregator model: never imply AnimesIce hosts video.
4. Treat collecting as a complementary loop to discovering and watching anime; do not imply monetary value or returns.
5. Keep the product in pt-BR, including copy and date formats.

## Accessibility & Inclusion

No product-specific compliance standard is confirmed. Preserve and extend keyboard operation, visible focus, skip navigation, reduced-motion support, and readable content. Consider low-light viewing and mobile performance when making product decisions.
