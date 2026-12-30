IDL compiler
============

.. index:: idlts, IDL, XCDR

The ``idlts`` launcher invokes the Cyclone DDS ``idlc`` frontend with the
TypeScript backend. It writes a typed ES module (``.ts``) and a runnable
JavaScript module (``.mjs``). Regenerate both when the IDL changes.

.. code-block:: console

   $ npx idlts -I common -D USE_SENSOR Reading.idl -o generated

To validate a single input in CI, run ``npx idlts --check Reading.idl``.
This runs generation in a temporary directory, verifies both output files
and removes the directory. Compiler diagnostics go to the terminal and
a failed check returns a nonzero exit status. Include the same ``-I``,
``-D`` and ``--lower-bitsets`` options as your normal build. Omit ``-o``
and ``-b``. Run ``npx idlts --help`` for launcher options, ``-h`` for the
compiler options or ``--version`` for the binding version.

The launcher defaults to final extensibility. Use explicit IDL annotations
when other language bindings share the definition. The frontend resolves
includes, constants, typedefs and union labels.

.. list-table:: Type mapping
   :header-rows: 1

   * - IDL
     - TypeScript value
   * - Integer up to 32 bits, float, double
     - ``number``
   * - Signed or unsigned 64-bit integer
     - ``bigint``, for example ``123n``
   * - String, boolean
     - ``string``, ``boolean``
   * - ``wchar``
     - Numeric UTF-16 code unit outside the surrogate range
   * - ``wstring`` or ``wstring<N>``
     - JavaScript string, bounded in UTF-16 code units
   * - ``@external`` member
     - The underlying value, with no pointer or wrapper
   * - Sequence or fixed array
     - Array with the declared bounds or dimensions
   * - Bitmask
     - ``number`` through 32 bits, otherwise ``bigint``
   * - Enum
     - Named numeric value
   * - Struct
     - Object with named properties
   * - Union
     - Object with ``discriminator`` and the selected branch's ``value``
   * - Optional member
     - Optional property, omitted when absent

For octet sequences and fixed octet arrays, generated TypeScript accepts a
``Uint8Array``, a Node.js ``Buffer`` or an array of numbers in the range 0 to 255.
Typed byte inputs use a bulk copy. Recompile existing IDL to update the
generated TypeScript declarations. Decoding returns independent number arrays.

Wide text and external storage
------------------------------

.. index:: wchar, wstring, external members

.. code-block:: idl

   @final struct Display {
     wchar symbol;
     wstring<8> title;
     @external long count;
   };

.. code-block:: typescript

   const value = { symbol: 0x03a9, title: 'A🌍', count: 42 };
   const bytes = DisplayType.serialize(value);
   console.log(DisplayType.deserialize(bytes).title);

The title uses three UTF-16 code units. A supplementary character such as
the globe occupies two units, so it fits in ``wstring<2>`` and cannot be a
single ``wchar``. A wide string carries its byte length followed by UTF-16
in the selected byte order without a terminator. Embedded NUL and malformed
surrogate pairs are rejected. Ordinary ``string`` bounds count UTF-8 bytes.
The Cyclone 11.1 frontend does not preserve ``wchar`` union case labels
reliably, so the generator rejects that discriminator.

``@external`` affects storage in native mappings. Struct members and union
branches have the same wire encoding as their underlying values. Only
``@optional`` allows a struct property to be omitted.

Legacy keys
-----------

.. index:: pragma keylist

.. code-block:: idl

   struct Location { long id; string label; };
   struct Report { Location site; long count; };
   #pragma keylist Report site.id

The frontend resolves the key path before generation. For this example,
pass ``{ site: { id: 5, label: 'west' } }`` to ``registerInstance()``.
Changing ``label`` preserves the instance. An empty list selects a keyless
topic. Declare key fields separately because a shared declaration can mark
all its declarators as keys. Keep legacy pragmas and ``@key`` in separate
translation units. Use ``npx idlts -f keylist Legacy.idl`` when pragma
processing must be enabled alongside other annotations.

Cyclone 11.1's dynamic descriptor builder excludes wide key fields. The
binding supplies key offsets for generated flat final structs with scalar
or string fields and XTypes metadata. For more complex keyed topics use a
numeric or narrow string key and keep wide text in the payload.

Choose an encoding
------------------

The generated type support exposes ``representations`` and
``defaultRepresentation``. Final-only graphs default to XCDR1, and
appendable and mutable graphs default to XCDR2 when available. Explicit
IDL restrictions apply across the graph. Regenerate older mappings to
enable the new XCDR1 choices.

.. code-block:: typescript

   const writer = topic.createWriter({ dataRepresentation: 'xcdr1' });
   const frame = DisplayType.serialize(value, { representation: 'xcdr1' });

XCDR1 appendable samples use plain CDR. The sample or optional parameter
supplies the end boundary. Nested appendable members without an independent
boundary, including collection elements, require XCDR2. XCDR2 prefixes the
aggregate with a length header. Place new fields at the end of
appendable types.

Mutable types use XCDR1 parameter lists or XCDR2 member headers. Use stable
member IDs. The XCDR1 decoder accepts short and extended headers and the
encoder emits extended headers. Unknown members marked ``@must_understand``
cause decoding to fail.

When type library support is enabled, generated mappings include XTypes
TypeInformation and TypeMapping for discovery. The ``-t`` flag suppresses
this metadata. See :doc:`howtos/matching` for strict validation.

Typed vector buffers
--------------------

.. index:: vectors, typed numeric buffers

Use ``withTypedVectors()`` on generated type support to select top-level
numeric arrays or sequences of fixed-layout values. The new mapping uses
``Float64Array`` for the selected fields and XCDR2 for serialization.
The IDL type name, XTypes metadata and wire layout stay the same.
A reader using the ordinary object mapping can receive samples from a
typed-vector writer, and either writer can send to a typed-vector reader.
Use XCDR2 on the ordinary writer. Cyclone requires consistent topic QoS
inside a single participant, so use separate participants when the two
mappings advertise different representation lists.

.. code-block:: idl

   @final struct Vector { double xyz[3]; float confidence; octet category; };
   @final struct Frame { unsigned long frameId; sequence<Vector, 1024> vectors; };

This sequence has five numbers per vector. Flatten each element in IDL field
order. Fixed multidimensional arrays use row-major order.

.. code-block:: typescript

   const PackedFrameType = FrameType.withTypedVectors('vectors');
   const topic = participant.createTopic('Frames', PackedFrameType);
   const writer = topic.createWriter();
   const reader = topic.createReader();
   const vectors = new Float64Array(5 * 1024);
   const receive = { vectorBuffers: { vectors } };

   writer.write({ frameId: 7, vectors: Float64Array.of(1, 2, 3, 0.75, 4) });
   const frame = reader.takeOne(undefined, receive);

Each value is checked against its original IDL numeric type when writing,
including integer range, float overflow and collection bounds. Eligible
elements contain 8-, 16-, or 32-bit integers, ``float`` or
``double``, fixed numeric arrays or final fixed-layout structs. Octet
collections such as ``sequence<octet>`` keep their ordinary representation.

Without ``vectorBuffers``, decoded vectors allocate their own storage.
When a supplied buffer is large enough, the result covers just the
decoded values and a subsequent take can overwrite them. Use a separate
buffer for each selected field. If storage is too small or shares the
serialized input's backing store, decoding allocates a new array instead.
Keep input vectors and the CDR destination in separate backing stores
when using ``serializeInto``.

Recursive types and inheritance
-------------------------------

.. index:: recursion, inheritance, forward declaration

A forward declaration lets a sequence refer back to a named struct or
union. Use an empty sequence to terminate a branch.

.. code-block:: idl

   module Graph {
     struct Node;
     @final struct Node {
       @key long id;
       sequence<Node, 4> children;
     };
   };

.. code-block:: typescript

   import { Graph_NodeType } from './generated/Graph.js';

   const root = { id: 1, children: [{ id: 2, children: [] }] };
   const data = Graph_NodeType.serialize(root);
   const copy = Graph_NodeType.deserialize(data);

The key identifies the root instance. The native dynamic type API resolves
references when constructing keyed descriptors. Recursive type discovery
requires recursive XTypes support in the core. The codec permits up to
64 nested recursive references on a path. Cyclic JavaScript objects exceed
this limit. Recursive paths must cross a sequence or an optional struct member.
For a linked list, use ``@external @optional Node next`` and omit ``next``
on the last node.

Derived structs expose inherited fields on the same object as the declared
fields. A derived writer accepts the base key in ``registerInstance()``.
The compiler retains the member IDs and generates the XTypes metadata for
the declared inheritance hierarchy.

Fixed multidimensional arrays use nested arrays in declaration order.
For example, ``long grid[2][3]`` takes two rows of three numbers. The limit
of one million elements applies to the product of the dimensions. For
octets each row can be a Uint8Array. IDL constants for supported numeric,
boolean, string and enum values are exported with their resolved values.

Bitmasks
--------

.. index:: bitmask, bit_bound, position

.. code-block:: idl

   @bit_bound(10) bitmask Options { Enabled, @position(9) Fast };
   @bit_bound(64) bitmask Wide { Low, @position(63) High };

The generated ``Options.Enabled`` and ``Options.Fast`` values are 1 and
512. Combine them using ``Options.Enabled | Options.Fast``. For a 32-bit
mask use ``(a | b) >>> 0`` to keep the result unsigned. Bounds above
32 use bigint, so ``Wide.High`` equals ``1n << 63n``. Both encoding and
decoding reject bits at undeclared positions.

Packed bitsets
--------------

.. index:: bitset, bitfield

Cyclone DDS 11.1 cannot parse native IDL bitsets. The npm launcher offers
an explicit compatibility mode for applications that can agree on a
packed unsigned integer. Use one input file per invocation.

.. code-block:: idl

   bitset Controls {
     bitfield<1> active;
     bitfield<3, int8> delta;
     bitfield<4> channel;
   };
   @final struct Packet { Controls bits; };

.. code-block:: console

   $ npx idlts --lower-bitsets Packed.idl -o generated

.. code-block:: typescript

   import { Controls, PacketType } from './generated/Packed.js';

   const bits = Controls.pack({ active: true, delta: -2, channel: 7 });
   const bytes = PacketType.serialize({ bits });
   const fields = Controls.unpack(PacketType.deserialize(bytes).bits);

Share ``generated/Packed.wire.idl`` with other language bindings. This
file declares the unsigned typedef used for discovery and serialization.
Peers expecting a native bitset TypeObject will see a different type.
Direct ``idlc -l ts`` invocation does not perform this conversion.

Fields occupy successive bits from least to most significant. Unnamed
fields reserve padding. A previously declared base bitset can supply the
first fields. The total width must be 1 to 64 bits. Use decimal widths
after preprocessing. A one-bit field defaults to boolean, other fields
default to unsigned, and explicit signed integers use two's complement.
Fields wider than 32 bits and packed values wider than 32 bits use bigint.
