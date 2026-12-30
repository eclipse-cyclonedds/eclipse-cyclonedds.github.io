DataWriter
==========

.. index:: DataWriter

``write(value)`` validates, serializes and publishes synchronously. Reliable
backpressure may block the JavaScript thread. For manual-by-topic liveliness,
call ``assertLiveliness()`` on the writer.

``registerInstance(key)`` returns a local bigint handle. Writing also
registers implicitly. ``lookupInstance(key)`` returns a handle or
``undefined``. ``dispose(keyOrHandle)`` and ``unregisterInstance(keyOrHandle)``
accept all key fields or a handle known to this writer. Discard the handle
after unregistering. See :doc:`/howtos/instances`.

Writer policies include ``lifespanMs``, ``transportPriority``,
``ownershipStrength`` for exclusive ownership and
``autodisposeUnregisteredInstances`` (true by default).
