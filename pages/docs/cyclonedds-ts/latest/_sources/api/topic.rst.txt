Topic and TypeSupport
=====================

.. index:: Topic, TypeSupport

``topic.createWriter(qos)`` and ``topic.createReader(qos)`` return typed
endpoints. Both accept an optional policy object. The ``topic.type``
property holds the type support used at creation.

Use ``type.serialize(value, options)`` to produce a Buffer and
``type.deserialize(bytes)`` to decode a Uint8Array. Options include
``representation`` and ``endianness`` (``little`` or ``big``). Inspect
``representations`` and ``defaultRepresentation`` before selecting the
encoding. Strings are bounded in UTF-8 bytes. The binding
sets no sample size limit of its own. Cyclone DDS readers drop samples
received over the network above ``MaxSampleSize`` (at most 2 GiB - 1), and
sample sizes are 32-bit throughout Cyclone DDS. For large octet
sequences, decode with ``octets: 'view'`` or ``'copy'`` to avoid creating
a JavaScript number for each byte.
