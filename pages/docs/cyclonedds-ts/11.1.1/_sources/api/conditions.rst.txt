Conditions, WaitSets and listeners
==================================

.. index:: WaitSet, ReadCondition, GuardCondition, StatusCondition, listeners

Wait for unread samples
-----------------------

Create conditions on a reader or participant and attach them to a WaitSet
from the same participant. A guard condition lets application code wake the
waiter, for example during shutdown.

.. code-block:: typescript

   const unread = reader.createReadCondition({ sampleState: 'not-read' });
   const stop = participant.createGuardCondition();
   const set = participant.createWaitSet().attach(unread).attach(stop);
   try {
     const ready = await set.wait(5000);
     if (ready.includes(unread)) console.log(unread.take());
   } finally {
     set.close();
     stop.close();
     unread.close();
   }

Call ``stop.setTrigger()`` to signal the guard and ``stop.setTrigger(false)``
to clear it. A triggered condition remains ready until the underlying state
changes. Calling ``wait()`` leaves all samples in place.

``wait(timeoutMs, signal)`` resolves to the currently triggered conditions.
Omit the timeout to wait indefinitely, or pass zero for a snapshot.
Timeout, cancellation, an empty set or closing the set during a wait returns
an empty array. A closed set rejects new waits. Native waits use bounded
worker-pool calls of at most 50 ms to recheck cancellation. Many concurrent
waits share Node's worker pool. Attach multiple conditions to one set when
possible. Closing a condition detaches it from every set. Closing a set
leaves its conditions open.

Select samples
--------------

``reader.createReadCondition(filter)`` accepts any combination of the
following fields. All supplied fields must match.

* ``sampleState`` is ``read`` or ``not-read``.
* ``viewState`` is ``new`` or ``not-new``.
* ``instanceState`` is ``alive``, ``disposed`` or ``no-writers``.

A read condition offers the same read and take methods as the reader.
Both operate on the same history. A query condition adds a synchronous
boolean predicate. Taking from this query leaves nonmatching samples
available to the reader and other queries.

.. code-block:: typescript

   const hot = reader.createQueryCondition(
     sample => sample.temperature > 30, { sampleState: 'not-read' });
   console.log(hot.take());

Content-filtered topics
-----------------------

Use a named filtered topic for a reader that should see only matching
values. Create writers on the original topic.

.. code-block:: typescript

   const north = topic.createContentFilteredTopic('north', s => s.label === 'north');
   const northernReader = north.createReader({ historyDepth: 64 });

Each filtered reader has independent history. It forwards lifecycle
notifications for instances whose data passed its filter. Query conditions
match valid samples only. Use synchronous, side-effect-free predicates.

Filtering runs on the JavaScript thread after DDS admits data to its history.
It does not reduce network traffic. A burst can overwrite data in a shallow
native history before evaluation. Size history for the incoming rate.
A filtered reader or a reader with a query condition retains selected
wire buffers locally for subsequent reads. Use resource limits with
``keep-all``. Closing a filtered topic closes its readers and leaves the
original topic open.

Monitor endpoint status
-----------------------

Create one status condition per endpoint. Use ``changes`` to inspect pending
changes and ``take()`` to acknowledge them. Close the condition before
creating another on that endpoint.

.. code-block:: typescript

   const matches = writer.createStatusCondition(['publicationMatched']);
   const set = participant.createWaitSet().attach(matches);
   if ((await set.wait(2000)).includes(matches)) {
     console.log(matches.take(), writer.matchedCount);
   }
   set.close();
   matches.close();

For asynchronous handling, pass an object of callbacks to ``setListener``.
Calling it again replaces the callbacks. Call ``setListener()`` with no
arguments to unregister. Close the endpoint to release its native subscription.

.. code-block:: typescript

   reader.setListener({
     dataAvailable(r) {
       for (const sample of r.take()) console.log(sample);
     },
     subscriptionMatched(r) { console.log(r.matchedCount); }
   });

Reader events include ``dataAvailable``, ``subscriptionMatched``,
``requestedDeadlineMissed``, ``requestedIncompatibleQos``, ``sampleLost``,
``sampleRejected`` and ``livelinessChanged``. Writer events include
``publicationMatched``, ``offeredDeadlineMissed``, ``offeredIncompatibleQos``
and ``livelinessLost``.

Notifications are coalesced. Drain available batches or use ``samples()``
for a continuous stream. A listener acknowledges the statuses it handles.
Avoid competing consumers of the same status or samples. Callbacks run on
the Node.js event loop and can close or unsubscribe their own endpoint.

Detailed status values
----------------------

Status getters return a snapshot and reset the corresponding change
counters. Totals remain available. Match status includes the current
count and the handle of the last peer involved.

* Writers expose ``publicationMatchedStatus()``, ``livelinessLostStatus()``
  and ``offeredDeadlineMissedStatus()``.
* Readers expose ``subscriptionMatchedStatus()``, ``livelinessChangedStatus()``,
  ``requestedDeadlineMissedStatus()``, ``sampleLostStatus()`` and
  ``sampleRejectedStatus()``. The last reports the rejection reason and
  instance handle.
* Both expose ``incompatibleQosStatus()``.
* Topics expose ``inconsistentTopicStatus()`` and the ``inconsistentTopic``
  event. Explicit subscribers support the ``dataOnReaders`` event.
  Both events work with status conditions and listeners.

DDS gives the subscriber's ``dataOnReaders`` listener precedence over
``dataAvailable`` callbacks on its readers. Drain the readers from that
listener or remove it before using reader-level listeners or iterators.
