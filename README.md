# drives

CLI to seed, mirror, and serve a Hyperdrive or Localdrive

```
npm i -g drives
```

## Usage
```bash
Usage: drives [command] [options]

Commands:
  init                     Initializes a new storage on the cwd
  touch                    Create a writable Hyperdrive
  mirror <src> <dst>       Mirror a drive into another drive
  ls <src> [path]          List files of the drive
  seed [key]               Share a Hyperdrive
  download <key>           Archive download a Hyperdrive by key
  serve <src>              Creates a HTTP drive server
  put <src> <path> <blob>  Create a file
  entry <src> <path>       Show a single entry file
  get <src> <path>         Show the file content
  rm <src> <path>          Delete a file
  info <key>               Show info about the Hyperdrive
  purge <key>              Delete all local storage of the drive
  truncate <src>           Truncate a Hyperdrive to a specific version
  history <src> [path]     List historical changes to a Hyperdrive
  diff <src> <from> [to]   Compare two Hyperdrive versions
  extract <src> <path>     Extract a file from a Hyperdrive version
```

## API
Use `drives --help` for more information, `drives mirror --help`, etc.

#### Storage

By default, it tries to use `.drives` from the current directory.

If it doesn't exists then it will go back `../` until it finds an existing `.drives`.

If it doesn't find anything, then it will create and use a global folder at `~/.drives`.

You can always set `--storage [path]` to force a different location.

#### Initialize
It creates the `.drives` storage folder in the current working directory.

```bash
drives init
# Notice: new storage at /home/user/Desktop/my-project/.drives/corestore
```

Useful to avoid doing a parent lookup, and not using the home folder.

#### Create a writable Hyperdrive
```bash
drives touch
# New drive: <z32 key>
```

#### Mirror any drive into another
Source and destination can be a folder path or a drive key.

```bash
drives mirror <src> <dst>
```

Use `--live` for real-time mirroring.

Use `--dry-run` to disable writing changes. There is `--help` for more.

Use `--journal /path/to/sync.jsonl` to append a machine-readable record after
each completed sync. Each record includes wall-clock start and completion
times, source and destination versions before and after the sync, and the
changed paths. Keep the journal outside any mirrored local directory.

Use `--batch` when the destination is a Hyperdrive to commit all changes in a
mirror pass as one atomic append batch. A batch can still span multiple
Hyperdrive version numbers; the journal records the exact before/after range.
In live mode, each filesystem watch event becomes one batch.

Note: it ignores `.drives`, `.git`, `.github`, `.DS_Store`, and `package-lock.json` entries.

#### List files
```bash
drives ls <key or path>
```

#### Share a drive
```bash
drives seed [my-drive-key]
```

#### Archive download a Hyperdrive

Continuous `download` with all past historical states, useful to checkout on older versions:

```bash
drives download <my-drive-key>
```

#### Serve a drive via HTTP
```bash
drives serve <key or path>
# HTTP server on http://localhost:5000
```

URL requests are like `/path/to/file`, i.e. `http://localhost:5000/index.js`.

For security, requests to `/.drives/*` are rejected, so mind the storage location!

#### Show storage size, version, etc
```bash
drives info <my-drive-key>
```

#### Inspect version history

List all historical changes to a file without checking out every drive
version:

```bash
drives history <my-drive-key> /path/to/file.py
drives history <my-drive-key> --prefix /package --reverse --limit 20 --json
```

Add `--hash` to download historical file blobs and include their SHA-256
hashes. Without `--hash`, history reads only the metadata core.

Compare two versions:

```bash
drives diff <my-drive-key> 120 135
drives diff <my-drive-key> 120 --prefix /package --json
```

Extract a file exactly as it existed at a version. Output is binary-safe:

```bash
drives extract <my-drive-key> /path/to/file.py --version 120
drives extract <my-drive-key> /image.png --version 120 --output image.png
```

Hyperdrive versions do not contain wall-clock timestamps. A mirror journal
provides that mapping for future syncs, but cannot reconstruct timestamps for
older versions. It records when files were synchronized, not when a running
process imported them; Python processes that lazily import from a mutable
mirror still need import-time instrumentation or immutable release directories
for exact runtime provenance.

## License

Apache-2.0
