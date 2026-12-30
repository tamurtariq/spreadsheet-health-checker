---
title: "How do you wait for a dev server before running tests?"
description: "Check that your dev server owns its port and can handle requests. Try a slow startup, a redirect and a timeout with ProcBox, then inspect the logs."
pubDate: 2026-12-30
tags: ["dev servers", "integration testing", "ProcBox"]
author: "Tamur Tariq"
---

Before you start the tests, check that the server you launched owns the port and can handle the request your test depends on. Give it a deadline. If you’re testing search, for instance, have the server return HTTP 204 from `/ready` once it can query the index.

## What can go wrong after the port opens?

Imagine your first test searches for a book you know is in the catalogue. It fails. You run the same test again a few seconds later and the book turns up.

The server opened its port while it was still loading the search index. A TCP connection would have succeeded the whole time. Even a request to the homepage might have returned HTTP 200 if the server could serve that page from a file.

You could add a five-second delay. Now every run takes five seconds longer, and the test still fails on the day the index takes six seconds to load.

Give the test runner a read-only endpoint it can call repeatedly. In this example, `/ready` returns HTTP 503 while the index loads and 204 once searches can run. Check who owns the port, too. Yesterday’s dev server could still be answering requests.

## How can you reproduce a false start locally?

The [ProcBox readiness test](https://github.com/tamurtariq/procbox/blob/3304b6444c4c78c6858b4baece4ec81f94fa5cd5/test/ready.mjs) simulates that delay with a tiny local server. It counts requests, so you can reproduce the same sequence without building a search index.

Both examples come from ProcBox’s own test suite. Tamur Tariq, the author of this guide, maintains the project.

On Windows, open PowerShell in a trusted checkout of [ProcBox 0.6.0-alpha.1](https://github.com/tamurtariq/procbox/tree/3304b6444c4c78c6858b4baece4ec81f94fa5cd5) with Node.js 24 installed. The scripts start and stop temporary servers on `127.0.0.1` and need permission to inspect local TCP listeners.

Build `procbox.exe` from source or download it with `SHA256SUMS.txt` from the [same release](https://github.com/tamurtariq/procbox/releases/tag/v0.6.0-alpha.1). The alpha is unsigned. If you downloaded the executable, compare the hash from `Get-FileHash ./procbox.exe` with the entry for `procbox.exe` in the checksum file before running it.

With the executable in the repository root, check the version.

```powershell
./procbox.exe version
Write-Output "exit=$LASTEXITCODE"
```

You should see `0.6.0-alpha.1` and `exit=0`. Then run the test.

```powershell
node test/ready.mjs
Write-Output "exit=$LASTEXITCODE"
```

The script runs three servers in turn. Here’s what happens each time it calls `procbox start`.

| Response from `/ready` | Deadline | Result |
| --- | --- | --- |
| Two 503s, then a 204 | 15 seconds | The third request succeeds. Startup exits with 0. |
| A 302 redirect to `/other` on every request | 8 seconds | ProcBox keeps trying `/ready` until startup exits with 1. |
| The server never replies | 8 seconds | Startup times out and exits with 1. |

**You should see `exit=0` in PowerShell.** The script expects the last two starts to fail. After each failure it checks that the job is gone and binds to the same port again.

The [readiness check](https://github.com/tamurtariq/procbox/blob/3304b6444c4c78c6858b4baece4ec81f94fa5cd5/readiness.go) gives each request at most one second, or less if the deadline is close. ProcBox never follows redirects. It checks port ownership before the request and again after a 2xx response.

If you see `inspect local TCP listeners: Access is denied`, check the permissions in your development environment. A longer timeout won’t give ProcBox access to the listener.

## When should a timeout leave the server running?

If you’re debugging a server that ProcBox already supervises, use `wait`. A failed readiness check during `start` cleans up the new job. A `wait` timeout leaves the job running so you can read its logs.

Try the [second test](https://github.com/tamurtariq/procbox/blob/3304b6444c4c78c6858b4baece4ec81f94fa5cd5/test/wait.mjs) from the same checkout.

```powershell
node test/wait.mjs
Write-Output "exit=$LASTEXITCODE"
```

The script gives `/stuck` one second to reply. When `wait` exits with 2, the script looks up the job by its run ID and reads the last two log lines. The final line says `original`.

The script then stops that server and starts another under the same name. Ask for the last line by name alone and you’ll get `replacement`. Pass the original run ID and `status`, `wait` and `logs` all report that the ID has changed.

Both scripts exited with 0 on Windows with Node.js 24.15.0. They also passed in the [Windows and Linux CI run](https://github.com/tamurtariq/procbox/actions/runs/52465720444).

In your own PowerShell test runner, save the output of a successful `procbox start --json` in `$job` using `ConvertFrom-Json`. For a supervised server with a declared port and a `/ready` endpoint, put this check just before the test command.

```powershell
./procbox.exe wait $job.name --id $job.id --http /ready --timeout 15s
if ($LASTEXITCODE -ne 0) {
    ./procbox.exe logs $job.name --id $job.id --tail 20
    throw "Readiness check failed for run $($job.id)"
}
```

ProcBox can only recheck jobs it supervises. Keep the run ID with the test results, too. If the first search fails after `/ready` succeeds, you’ll know exactly which server’s logs to read.
