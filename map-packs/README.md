# Map packs

Map packs in this folder are hosted as downloadable content and are deliberately **not copied into the Android app bundle** by the APK workflow.

## Adding a pack
1. Add a versioned JSON descriptor.
2. Validate its schema and geometry bounds.
3. Compute the Git blob SHA-1 for the exact file bytes:
   `git hash-object map-packs/<pack>.json`.
4. Pin that hash and the raw-content URL in the client map manifest.
5. Add CI validation that the pinned hash matches the repository file.
6. Test first download, cache persistence, offline reload and failure recovery on Android.

The client verifies the pinned Git blob hash before parsing and caches the JSON locally. A map update therefore requires updating the pinned hash in the client and shipping a compatible app update.
