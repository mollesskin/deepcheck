/* Draws the heat map of /heatmap over a picture. The same file is used by the extension. */
window.drawHeat = (canvas, map, width, height) => {
  const small = document.createElement("canvas");
  small.width = map.cols;
  small.height = map.rows;
  const pixels = new ImageData(map.cols, map.rows);
  map.grid.flat().forEach((value, i) => {
    // From transparent through yellow to red.
    pixels.data.set([255, Math.round(215 - 175 * value), Math.round(60 - 40 * value), Math.round(215 * value ** 1.2)], i * 4);
  });
  small.getContext("2d").putImageData(pixels, 0, 0);
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(small, 0, 0, width, height);
};
