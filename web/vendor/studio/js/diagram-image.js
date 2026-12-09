/* Raster export from the same standalone SVG used by Save SVG. */
(function (global) {
  'use strict';
  function pngSize(width, height) {
    if (!(width > 0 && height > 0 && Number.isFinite(width) && Number.isFinite(height))) throw new Error('Invalid diagram size');
    // Crisp small diagrams, bounded canvas allocation for mobile browsers.
    const scale = Math.min(2, 4096 / width, 4096 / height, Math.sqrt(16000000 / (width * height)));
    return {width:Math.max(1, Math.floor(width * scale)), height:Math.max(1, Math.floor(height * scale))};
  }
  async function toPNG(source, width, height, background) {
    const size = pngSize(width, height);
    const url = URL.createObjectURL(new Blob([source], {type:'image/svg+xml;charset=utf-8'}));
    try {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('Could not render the diagram image'));
        image.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = size.width; canvas.height = size.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Could not create the diagram image');
      if (background !== 'transparent') {
        context.fillStyle = background || '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return await new Promise((resolve, reject) => canvas.toBlob(blob => {
        if (blob) resolve(blob); else reject(new Error('Could not encode the PNG image'));
      }, 'image/png'));
    } finally { URL.revokeObjectURL(url); }
  }
  global.SXMLImage = {pngSize, toPNG};
})(window);
