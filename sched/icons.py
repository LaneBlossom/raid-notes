"""Raid Notes 線條小圖示：CSS mask，顏色吃 currentColor，所以會跟著主題變色。
用法：ICON_CSS 放進 <style>；HTML 裡寫 <i class="ic ic-cal"></i>"""
from urllib.parse import quote
P = {
 'cal': '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
 'calplus': '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/>',
 'check': '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
 'users': '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.4 2.7-6 6-6s6 2.6 6 6"/><circle cx="17.2" cy="9" r="2.5"/><path d="M16.5 14.2c2.6.3 4.5 2.4 4.5 5"/>',
 'phone': '<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.5h2"/>',
 'swords': '<path d="M5 5l14 14M19 5L5 19M3.5 16.5l4 4M16.5 20.5l4-4M5 5h3.5M5 5v3.5M19 5h-3.5M19 5v3.5"/>',
 'gear': '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/><circle cx="12" cy="12" r="6.6"/>',
 'user': '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7"/>',
 'spark': '<path d="M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z"/><path d="M18.5 15.5v5M16 18h5"/>',
 'warn': '<path d="M12 3.5L21.5 20h-19z"/><path d="M12 10v4.5M12 17.2v.3"/>',
 'x': '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
 'link': '<path d="M10 14a4 4 0 0 1 0-5.6l3-3a4 4 0 0 1 5.6 5.6l-1.5 1.5"/><path d="M14 10a4 4 0 0 1 0 5.6l-3 3a4 4 0 0 1-5.6-5.6l1.5-1.5"/>',
 'chat': '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>',
 'hand': '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V11M11 11V4.8a1.5 1.5 0 0 1 3 0V11M14 11V6.5a1.5 1.5 0 0 1 3 0V14c0 4-2.6 7-6.3 7-2.8 0-4.6-1.6-6-4.4l-1.2-2.4a1.5 1.5 0 0 1 2.6-1.5L8 14.5"/>',
 'sheet': '<rect x="5" y="4" width="14" height="17" rx="2"/><rect x="9" y="2.5" width="6" height="3.5" rx="1"/><path d="M8.5 11h7M8.5 14.5h7M8.5 18h4"/>',
 'book': '<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5z"/><path d="M5 20.5A2.5 2.5 0 0 1 7.5 18H19v3H7.5"/>',
 'flask': '<path d="M9 3h6M10 3v6l-5.2 9.2A2 2 0 0 0 6.5 21h11a2 2 0 0 0 1.7-2.8L14 9V3"/><path d="M7 15h10"/>',
 'shield': '<path d="M12 3l8 3v6c0 4.9-3.4 8-8 9-4.6-1-8-4.1-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
 'key': '<circle cx="8" cy="15" r="4.2"/><path d="M11 12l9-9M16.5 6.5l3 3M14 9l2 2"/>',
 'crown': '<path d="M3.5 8l4.2 4.2L12 5l4.3 7.2L20.5 8l-1.8 10.5H5.3z"/><path d="M5.5 21h13"/>',
 'pen': '<path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 013 3L8 18.5z"/><path d="M13.5 7l3 3"/>',
 'star': '<path d="M12 3.2l2.6 5.5 6 .7-4.5 4.1 1.3 5.9L12 16.4l-5.4 3 1.3-5.9-4.5-4.1 6-.7z"/>',
 'clock': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
 'plus': '<path d="M12 5v14M5 12h14"/>',
 'pin': '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
}
def _url(body):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">{body}</svg>'
    return 'url("data:image/svg+xml,' + quote(svg) + '")'
ICON_CSS = ('.ic{display:inline-block;width:1.15em;height:1.15em;vertical-align:-.2em;flex:none;background:currentColor;'
            '-webkit-mask:var(--m) center/contain no-repeat;mask:var(--m) center/contain no-repeat}\n'
            + '\n'.join(f'.ic-{k}{{--m:{_url(v)}}}' for k, v in P.items()))
EMOJI = {'✅': 'check', '👥': 'users', '📲': 'calplus', '📱': 'phone', '⚔️': 'swords', '⚔': 'swords', '⚙️': 'gear', '👤': 'user',
         '✨': 'spark', '⚠️': 'warn', '❌': 'x', '📅': 'cal', '🗓️': 'cal', '📆': 'cal', '🔗': 'link', '💬': 'chat', '🙋': 'hand',
         '📋': 'sheet', '🧪': 'flask', '🛡️': 'shield', '🔑': 'key', '👋': 'hand', '📖': 'book', '🎉': 'star', '🕐': 'clock', '🆕': 'plus'}
