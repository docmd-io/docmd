## Containers & Callouts

::: callout info "Semantic Callouts" icon:info # Inline comments starting with # are supported
Callouts highlight key notes, warnings, tips, and breaking changes. Choose from `info`, `tip`, `warning`, `danger`, or `success`.
::: /callout

::: grids 2
::: card "Feature Card" icon:sparkles
Cards frame rich content with optional icons, inline tags, and bottom-aligned actions.

::: tag "v0.11.0" style:success icon:check
::: button "GitHub" url:"external:https://github.com/docmd-io/docmd" icon:github
::: /card

::: card "Inline Widgets" icon:wand-2
Combine inline tags ::: tag "Zero-Config" style:primary icon:star ::: /tag and interactive tooltips ::: tip "Border-free Default UI v2" term:"Hover Tooltip" url:"external:https://docmd.io" ::: /tip directly inside prose.

::: button "Explore Docs" url:"external:https://docs.docmd.io" icon:book-open
::: /card
::: /grids

::: accordion-group exclusive
::: accordion "How does exclusive accordion mode work?" open
Opening any item inside `::: accordion-group exclusive` automatically collapses its siblings for clean, compact FAQs.
::: /accordion

::: accordion "Are collapsible and accordion interchangeable?"
Yes. `::: accordion` is a first-class alias for `::: collapsible`, so either name works identically across all templates.
::: /accordion

::: accordion "Can containers be nested?"
Yes. Place code blocks, lists, tags, buttons, and callouts inside cards, accordions, steps, or tabs.
::: /accordion
::: /accordion-group
