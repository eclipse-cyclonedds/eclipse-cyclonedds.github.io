DataReader
==========

.. index:: DataReader, SampleInfo

``take(maxSamples = 32)`` removes available samples and returns valid data.
``takeWithInfo(maxSamples = 32)`` also returns lifecycle notifications.
The corresponding ``read()`` and ``readWithInfo()`` methods retain the samples
and mark them as read. All four accept 1 through 65536 samples and an optional
second argument matching sample, view and instance states. For example,
``reader.read(8, { sampleState: 'not-read' })`` returns up to eight unread
values. See :doc:`conditions`.

Check ``info.validData`` before using ``data``.
The ``info`` object also contains ``sampleState``, ``viewState``,
``instanceHandle`` and ``instanceState``.
Use ``lookupInstance(key)`` for a known instance's local handle.

``samples({ signal, pollIntervalMs, maxSamples })`` iterates over valid
samples. An idle iterator waits for a native notification. An explicit
``pollIntervalMs`` adds a timer fallback. Break the loop, abort the signal
or close the reader to stop. A batch has already been taken when iteration
begins yielding its values.

Reader policies include ``timeBasedFilterMs`` (at most the deadline) and
``typeConsistency``. See :doc:`/howtos/matching`.
