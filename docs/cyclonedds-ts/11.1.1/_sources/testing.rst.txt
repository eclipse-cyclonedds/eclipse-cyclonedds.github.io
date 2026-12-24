Building, testing and benchmarking
===================================

.. index:: benchmarks, interoperability

Build the release configuration
-------------------------------

Use Node.js 20 or later with headers, npm, Git, CMake 3.20 or later and
C99 and C++17 compilers. Run the following in a fresh checkout. Set
``NODE_INCLUDE_DIR`` if the headers are outside the Node.js installation.

.. code-block:: console

   $ npm ci --include=dev --omit=optional
   $ git clone --depth 1 --branch "$(node scripts/core-ref.mjs)" https://github.com/eclipse-cyclonedds/cyclonedds.git build/source
   $ npm run build:native -- build/source
   $ npm test
   $ export DDSTS_C_PEER="$PWD/build/interop/ddsts_c_peer"
   $ export DDSTS_XCDR_PEER="$PWD/build/interop/ddsts_xcdr_peer"
   $ npm run test:integration

On Windows use Visual Studio with the C++ workload and tools for the
architecture of your Node.js process. The build helper uses npm's node-gyp
to install the matching Node.js headers and import library. For offline use,
set both ``NODE_INCLUDE_DIR`` and ``NODE_LIBRARY``. In PowerShell set the peer
paths before running the integration tests.

.. code-block:: powershell

   $env:DDSTS_C_PEER = "$PWD/build/interop/ddsts_c_peer.exe"
   $env:DDSTS_XCDR_PEER = "$PWD/build/interop/ddsts_xcdr_peer.exe"

The Windows CI build applies
``.github/patches/core-terminate-bounded-wstrings.patch`` to its Cyclone DDS
checkout before compiling. Apply the same patch when building against an
affected core revision to get correct C decoding of bounded wide strings.

Development follows the core master branch, whatever version it reports.
A release tag selects the matching numeric core tag, and CMake then
requires that exact core version.
The integration suite uses UDP discovery. The two environment variables
enable independent C peers for cross-language tests. Check the skipped
test count before accepting results.

Quality assurance
-----------------

Run these commands from the checkout after the native build. Each npm
command rebuilds the TypeScript code and generates any needed IDL fixtures.

Stress delivery and shutdown
~~~~~~~~~~~~~~~~~~~~~~~~~~~~

.. code-block:: console

   $ npm run test:stress -- --cycles 100 --bursts 16 --batch 64

Each cycle creates a participant and sends bursts to two reliable readers.
The defaults above exercise 204,800 deliveries. The test checks ordering,
payloads, WaitSet wakeups, listener callbacks and keyed instance transitions.
It closes entities with pending work and checks that no further callbacks
arrive. Cycles alternate between XCDR2 and XCDR1. The run has a ten-minute
timeout. JSON output includes resident memory, JavaScript heap usage and
external memory in bytes after explicit garbage collection. Use these
samples to investigate growth across cycles.

Soak long-lived endpoints
~~~~~~~~~~~~~~~~~~~~~~~~~

.. code-block:: console

   $ npm run test:soak -- --seconds 3600 --rss-mib 128 --heap-mib 32

The defaults above keep two reliable writer and reader pairs open for
one hour. The test alternates XCDR1 and XCDR2, ordinary and loaned
delivery, and checks sequence numbers, payload bytes, WaitSet wakeups
and loan detachment. Once per second it creates a second reader, checks
the burst and closes the reader with an iterator pending. It uses
loopback unless ``CYCLONEDDS_URI`` is set.

The JSON lines report elapsed milliseconds, verified primary deliveries,
reader rotations and memory in bytes after explicit garbage collection.
The baseline is the first measurement after the shorter of 60 seconds
or one fifth of the run. The test fails if sampled resident memory grows
by more than 128 MiB or the JavaScript heap grows by more than 32 MiB
from that baseline. Adjust the budgets for local diagnostics. A passing
soak cannot rule out small leaks. Use Memcheck for native allocations.

Check native allocations
~~~~~~~~~~~~~~~~~~~~~~~~

Use Linux with Valgrind installed and the same Node.js 22 runtime as the
Debian CI image. The test runs a shorter stress workload under Memcheck.

.. code-block:: console

   $ npm run test:leaks
   $ npm run test:leaks -- --cycles 20

Memcheck exits with code 42 for unsuppressed memory errors and definitely
or indirectly lost allocations. Inspect possible losses and reachable
allocations separately. The suppression file in ``test/qa/v8.supp`` covers
conditional branches in two V8 stack scanners. It suppresses no leak
reports. A clean run covers only the paths exercised by that workload.

Replay serialization failures
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

.. code-block:: console

   $ npm run test:fuzz -- --seed 12648430 --iterations 10000

The generator samples bounded strings, octets, integer limits, floating
point values, nested structures, unions and optional fields. It checks
each supported representation in both byte orders, decodes at nonzero
buffer offsets, compares re-encoded bytes and tests truncated frames.
The seed is a nonzero unsigned 32-bit integer. To reproduce a failure,
use the reported seed and set the iteration count to the reported
one-based iteration number.

Exchange samples with Python
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

.. code-block:: console

   $ python3 -m venv build/qa-venv
   $ build/qa-venv/bin/python -m pip install --only-binary=:all: -r test/qa/requirements.txt
   $ DDSTS_PYTHON="$PWD/build/qa-venv/bin/python" npm run test:python

The default interpreter is ``python3``. Both processes need UDP discovery
on domain 0. The Python peer declares ``Devices::Reading`` independently
and exchanges Unicode strings, a composite key and disposal notifications
with TypeScript. The reader requires exact type validation. The tests
exercise XCDR1, XCDR2 and an XCDR2 writer with a default reader.

Release checks run ten stress cycles per platform. Debian x64 also runs
the seeded generator and the Python peer. Debian ARM64 runs Memcheck.

.. _test-shared-memory:

Test shared memory
------------------

On Linux, build Cyclone DDS with ``ENABLE_ICEORYX=ON`` and use that
installation for the addon and runtime library path. The test needs the
Iceoryx PSMX plugin, a running ``iox-roudi`` service and sufficient shared
memory. The plugin and service are separate dependencies. After building
the addon, run the following in a shell with access to the service.

.. code-block:: console

   $ npm run qa:prepare
   $ export CYCLONEDDS_URI='<CycloneDDS><Domain><General><Interfaces><NetworkInterface name="lo" multicast="true"/><PubSubMessageExchange type="iox" config="INSTANCE_NAME=local;LOG_LEVEL=WARN;"/></Interfaces></General></Domain></CycloneDDS>'
   $ DDSTS_PSMX=local npm run test:shared-memory

The test starts a second Node.js process and checks both the decoded
payload and the PSMX receive callback. Delivery over UDP alone cannot
satisfy this check.

Run benchmarks
--------------

.. code-block:: console

   $ npm run benchmark -- --iterations 5000 --warmup 500 --json build/benchmark.json

Each case warms up before measuring. The default counts are shown above.
The generated HelloWorld message has a fixed ID and string and an octet
sequence of 32, 256 or 1024 bytes. Payload size counts sequence bytes only.
Both XCDR1 and XCDR2 run the following operations.

* Encode serializes the same object into a new buffer.
* Encode into reuses a destination buffer. Decode view borrows octets.
* The single-sample cases compare ``takeOne()`` with array and Buffer
  inputs. The loan case includes direct encoding, taking a batch, decoding
  an octet view and returning the loan. Small payloads can cost more to
  borrow than to copy.
* Decode deserializes a buffer prepared outside the timed loop.
* Local write plus take uses a matched reliable writer and reader in one
  participant. It includes both codec operations and native calls.
  It excludes discovery and measures no network round trip.

The table reports operations per second over the entire measured loop,
including timing overhead, and the 50th, 95th and 99th percentiles of
individual operation durations in microseconds. The runner checks the last
result of each case and fails on a missing local sample. JSON includes
the Node.js version, OS, architecture and run counts. Compare repeated runs
on the same idle host with the same runtime and build settings. Shared CI
runners can vary substantially. The workflow retains reports for inspection.

Sustained listener throughput
-----------------------------

.. code-block:: console

   $ npm run benchmark -- --duration 5000 --batch 64 --json build/throughput.json

The additional encode case uses a Node.js Buffer with the same bytes as
the number array. Each sustained case warms up for 100 ms and then runs
for the requested number of milliseconds. Defaults are 1000 ms and 32
samples per burst. Use zero duration to skip sustained measurements.

One reliable writer sends a burst to a local reader. A native notification
wakes the JavaScript listener, which takes the burst and checks sequence
numbers, payload length and boundary bytes before sending the next one.
Only one burst is outstanding. The report includes samples per second,
payload MiB per second, median and p99 whole-burst latency, and p99 Node.js
event-loop delay sampled at 1 ms resolution. These measurements include
JavaScript scheduling and validation. They do not measure transport between
hosts.
