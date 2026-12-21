# Admin spacing, focus and Overview values

The tab row has 5 mm of space above it. Focus no longer draws a large outline
around whole tab panels, the capability-table scroll container or the token
metadata scroll container. Keyboard-focus indicators remain on buttons, links,
fields, tabs and interactive chart sliders. Inactive tab panels remain hidden.

Overview's resource-ceiling and log-rotation values, including Unlimited,
SWI default and Rotation off, now use Studio's interface font at 16 px and
weight 500, replacing 19 px semibold monospace. Numeric values retain tabular
spacing. Supporting detail and security/build information retain their styles.

This change affects only `admin-shell.css` and `admin-overview.css`. Native APIs,
settings, policies, engine patches, authentication, sessions and OAuth behavior
are unchanged. The public Studio bundles are outside this release.
