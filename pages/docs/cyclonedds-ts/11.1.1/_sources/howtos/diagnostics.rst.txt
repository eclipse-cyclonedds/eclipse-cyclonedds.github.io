Diagnose installation and discovery
====================================

.. index:: ddsts, doctor, inspect, diagnostics, troubleshooting

Check the installed tools
-------------------------

From an application with ``@eclipse-cyclonedds/cyclonedds`` installed, run the following
commands. In a source checkout, build the binding and replace ``npx ddsts``
with ``node src/cli/ddsts.mjs``.

.. code-block:: console

   $ npx ddsts doctor
   $ npx ddsts doctor --json

``doctor`` loads the native addon and compiles a temporary IDL definition
through :doc:`the TypeScript backend </idlts>`. The checks run independently
and the command exits with status 1 if either fails. It reports whether
``CYCLONEDDS_URI`` is set without printing its contents or joining a domain.
The report includes local paths. Review them before sharing the output.

* If the addon is missing, verify that npm installed optional dependencies
  for the reported architecture and libc. Check ``CYCLONEDDS_TS_NATIVE``
  for a stale source build.
* If generation fails, check ``CYCLONEDDS_IDLC`` and
  ``CYCLONEDDS_IDLTS_BACKEND`` together. Make sure both belong to the same
  Cyclone DDS release. See :doc:`/distribution` for package layout.

Find a missing endpoint
-----------------------

Leave your publisher and subscriber running. In another terminal, use the
same discovery configuration and domain as the application.

.. code-block:: console

   $ npx ddsts inspect
   $ npx ddsts inspect --domain 0 --topic HelloWorld --timeout 3000 --json

``inspect`` joins the selected domain (0 through 232, default 0). It reads
the built-in publication and subscription topics after the discovery
interval (0 through 60000 milliseconds, default 1500). The optional topic
filter matches the exact name. The command closes its participant before
exiting. An empty result is a successful observation.

The JSON report has ``domain``, ``timeout`` and ``endpoints`` fields. Each
endpoint identifies its kind, GUID, participant GUID, topic and type.
Available QoS fields include entity name, reliability, durability and
partitions. Application samples and binary QoS data are omitted.

#. If the list is empty, remove the topic filter and increase the timeout.
   Verify the domain, network interfaces and discovery peers.
#. If only one side appears, check that the other process keeps its
   endpoint open during discovery.
#. If both sides appear, compare the type and partitions. Check whether
   the writer offers the reliability and durability the reader requests.
   Inspect ``matchedCount`` and ``incompatibleQosStatus()`` inside the
   application to confirm a match or identify a rejected policy. See
   :doc:`matching`.

Run the examples
----------------

From a source checkout with the native build complete, run ``npm run examples``.
The script builds the TypeScript runtime, generates the mappings and runs
three independent programs in domain 0.

* ``examples/instances/lifecycle.mjs`` observes disposal, revival and
  unregistration of a keyed sensor. See :doc:`instances`.
* ``examples/diagnostics/matching.mjs`` waits for an incompatible QoS
  event, reports the rejected policy and replaces the writer.
* ``examples/loans/frames.mjs`` decodes an octet view and returns the
  batch in a ``finally`` block. See :doc:`/api/loans`.
