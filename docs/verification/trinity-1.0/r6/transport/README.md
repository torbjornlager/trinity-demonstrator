# R6 · Keeping text types across nodes

**Proposal and working experiment, 25 December 2026.** Leave protocol 1's
default behaviour intact. Negotiate a value codec separately from the
source language. No production transport code is changed here.

## The important distinction

Consider an application that sends this value.

~~~prolog
text("ab", [a,b], ab, [97,98])
~~~

In the **wire representation** the four arguments are a string, a list of
character atoms, an atom and a list of integer codes. The current native
writer already produces those distinct spellings. The native reader selects
the source language's double_quotes flag, so the first two collapse. In
portable **program source**, the same quoted literal is intentionally a list.
The programmer can construct an actual string with atom_string(ab,S).

The experiment uses the existing writer and applies the equivalent of

~~~prolog
term_string(Value, Text, [double_quotes(string)]).
~~~

only to serialised values. The [prototype](codec.pl) also checks the end of
the field and retains the native portable-term exclusions. No new application
functor or reserved string prefix is needed. A source text field such as
src_text is decoded as a value first. Only the subsequent source reader
interprets quotes *inside* the program, in the chosen language.

## Proposed negotiation

1. A new WebSocket client offers `term_codec: "swi_text_1"` on
   transport_hello, version 1. The server explicitly echoes that value in
   transport_welcome if supported. Pin the selection to this connection.
   An absent or unknown acknowledgement never enables it. Reconnect and
   negotiate again after a peer restart.
2. Keep old peers on their existing paths. New peers using the typed
   contract must check both request and response support. When a result
   might contain strings, require the capability **before** dispatching
   the operation. In particular, a goal without strings can return one.
   Do not resend a side-effecting operation to try another encoding.
3. For an explicitly legacy interaction, keep representable values on the
   old path. A new sender asked to preserve a native string for an old
   peer reports an unsupported representation, including for nested strings.
   A user's explicit conversion to character atoms remains available.
4. Bind decoding to the agreed channel and field role. The test service
   uses an extra per-frame identifier to exercise mismatch rejection.
   Existing protocol 1 peers never need this field. Do not equate
   answer_terms, browser_pids, a language preference or the engine version
   with acceptance of the codec.
5. Native distribution and HTTP RPC need their own capability negotiation.
   A WebSocket welcome cannot establish support on a different connection.
   For HTTP, use an explicit variant agreed before execution, returned in
   the response and checked before reading it. Keep ordinary Studio query
   text on the language reader. Use one term for an encoded goal and its
   template or preserve the existing shared variable names and joint read.

## Evidence and limits

[Recorded run](results.json) using SWI-Prolog 11.0.4 and Chrome 159.
[17 fixtures](samples.pl) × two packaged bridge implementations × two
application quote modes produced **68 successful typed round trips**.
An additional eight string-free exchanges exercised absent and unknown
offers. In each typed case the browser encoded a value, a native reader
compared it against an independently constructed Prolog term, a real
[Web Prolog actor](echo.pl) echoed it and the browser checked the reply.
Variant equality checks types and variable aliasing at both ends. The
test also checks the application module's quote setting independently.
It covers empty text, Unicode, escaping, nested lists, a dict, shared
variables, source as data, and representative goal/template and reply shapes.

The [Chrome harness](check.cjs) extracts the actual wire predicates from the
two packaged scripts into separate SWI-WASM instances in browser pages.
It tests those predicates, not the full worker lifecycle. The loopback
[WebSocket fixture](server.pl) accepts only the listed samples. It never
executes a received goal. The actor is local to the native process.
The goal, success and error samples are inert structures, not live RPCs.
The prototype excludes cycles, attributed variables and existing ambiguous
portable terms. Other SWI-specific values, including blobs, are outside
this experiment. Production integration must retain existing size, parsing,
admission and resource checks.

A separate [old-peer check](legacy.pl) made a real connection to the
unchanged F5 /ws endpoint in an isolated container. Its version 1 welcome
acknowledged answer_terms, omitted term_codec and selected legacy on the
test client. The client refused a nested string before transmission.
This does not assert compatibility with every historical node.

## Next integration points

* Native [wire_text.pl](https://github.com/torbjornlager/swi-prolog-node/blob/991332c/prolog/web_prolog/wire_text.pl)
  and remote_protocol.pl need explicit codec arguments for values.
  Preserve the legacy arities. Do not globally change wire_read_options/1.
* Separate user source from encoded message, reply and input fields in
  node_ws.pl. Thread the selection through distribution.pl, rpc.pl and
  node_response.pl. Review source materialisation separately, particularly
  when serialising an already parsed clause as source text.
* Bring both browser bridges under the same negotiation. Their existing
  wire_read already uses string, whereas language_read uses chars.
  Check JSON and display-only bindings separately.
* Verify live cross-node actor send, RPC, promise, exceptions, statechart
  events, typed input and concurrent mixed-mode sessions with old and new
  peers. Include the case in which a remote operation would have side effects
  and capability support is absent. Keep these tests outside production.

## Repeat

From this directory, set TRINITY to the extracted F5 application's absolute
path and ARCHIVE to its absolute tarball path. Use Node 22, Playwright,
installed Chrome, native SWI 11.0.4 and the Docker image used by R6.

~~~sh
node check.cjs "$TRINITY" > /tmp/transport-results.json
cmp results.json /tmp/transport-results.json
sh legacy.sh "$ARCHIVE"
~~~

The JSON also records the Chrome version. The legacy fixture uses the
same disposable container name as the R6 collector. Run them sequentially.
