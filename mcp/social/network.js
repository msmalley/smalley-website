// Network defaults for every provider (IMAP, SMTP, fetch).
//
// Behind a VPN that carries IPv4 only, Node's "happy eyeballs" connection racing
// gives each address 250ms before moving on. High-latency IPv4 handshakes never
// finish inside that window and the IPv6 attempt fails outright, so every
// connection ends in ETIMEDOUT. Resolving IPv4 first and connecting to one
// address at a time works both on and off the VPN.

import dns from 'node:dns';
import net from 'node:net';

dns.setDefaultResultOrder('ipv4first');
net.setDefaultAutoSelectFamily(false);
