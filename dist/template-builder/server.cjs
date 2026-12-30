/******/ (() => { // webpackBootstrap
/******/ 	var __webpack_modules__ = ({

/***/ 873
(module, exports) {

var __WEBPACK_AMD_DEFINE_FACTORY__, __WEBPACK_AMD_DEFINE_ARRAY__, __WEBPACK_AMD_DEFINE_RESULT__;//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(row * cellSize, col * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();

(function (factory) {
  if (true) {
      !(__WEBPACK_AMD_DEFINE_ARRAY__ = [], __WEBPACK_AMD_DEFINE_FACTORY__ = (factory),
		__WEBPACK_AMD_DEFINE_RESULT__ = (typeof __WEBPACK_AMD_DEFINE_FACTORY__ === 'function' ?
		(__WEBPACK_AMD_DEFINE_FACTORY__.apply(exports, __WEBPACK_AMD_DEFINE_ARRAY__)) : __WEBPACK_AMD_DEFINE_FACTORY__),
		__WEBPACK_AMD_DEFINE_RESULT__ !== undefined && (module.exports = __WEBPACK_AMD_DEFINE_RESULT__));
  } else // removed by dead control flow
{}
}(function () {
    return qrcode;
}));


/***/ }

/******/ 	});
/************************************************************************/
/******/ 	// The module cache
/******/ 	const __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		const cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		const module = __webpack_module_cache__[moduleId] = {
/******/ 			// no module.id needed
/******/ 			// no module.loaded needed
/******/ 			exports: {}
/******/ 		};
/******/ 	
/******/ 		// Execute the module function
/******/ 		__webpack_modules__[moduleId](module, module.exports, __webpack_require__);
/******/ 	
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/compat get default export */
/******/ 	// getDefaultExport function for compatibility with non-harmony modules
/******/ 	__webpack_require__.n = (module) => {
/******/ 		const getter = module && module.__esModule ?
/******/ 			() => (module['default']) :
/******/ 			() => (module);
/******/ 		__webpack_require__.d(getter, { a: getter });
/******/ 		return getter;
/******/ 	};
/******/ 	
/******/ 	/* webpack/runtime/concatenation wrap */
/******/ 	// wrap a concatenated module body as a lazy, memoized accessor; mod is
/******/ 	// set before the body runs so re-entrant calls (require cycles) observe
/******/ 	// the partial exports like Node.js
/******/ 	__webpack_require__.cw = (body) => {
/******/ 		var mod;
/******/ 		return () => {
/******/ 			if (body) {
/******/ 				var fn = body;
/******/ 				body = 0;
/******/ 				mod = { exports: {} };
/******/ 				fn.call(mod.exports, mod, mod.exports);
/******/ 			}
/******/ 			return mod.exports;
/******/ 		};
/******/ 	};
/******/ 	
/******/ 	/* webpack/runtime/define property getters */
/******/ 	// define getter/value functions for harmony exports
/******/ 	__webpack_require__.d = (exports, definition) => {
/******/ 		for(var key in definition) {
/******/ 			if(__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
/******/ 				Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
/******/ 			}
/******/ 		}
/******/ 	};
/******/ 	
/******/ 	/* webpack/runtime/hasOwnProperty shorthand */
/******/ 	__webpack_require__.o = (obj, prop) => (Object.hasOwn(obj, prop));
/******/ 	
/******/ 	/* webpack/runtime/make namespace object */
/******/ 	// define __esModule on exports
/******/ 	__webpack_require__.r = (exports) => {
/******/ 		Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
/******/ 		Object.defineProperty(exports, '__esModule', { value: true });
/******/ 	};
/******/ 	
/************************************************************************/
let __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it needs to be in strict mode.
(() => {
"use strict";
// ESM COMPAT FLAG
__webpack_require__.r(__webpack_exports__);

// EXPORTS
__webpack_require__.d(__webpack_exports__, {
  COMPONENT_TYPES: () => (/* binding */ COMPONENT_TYPES),
  SCHEMA_VERSION: () => (/* reexport */ (/* inlined export .SCHEMA_VERSION */1)),
  applyPrintOptions: () => (/* reexport */ applyPrintOptions),
  componentDefaults: () => (/* binding */ componentDefaults),
  evaluateCondition: () => (/* reexport */ evaluateCondition),
  evaluateGroup: () => (/* reexport */ evaluateGroup),
  formatValue: () => (/* reexport */ formatValue),
  migrateDesign: () => (/* binding */ migrateDesign),
  renderHtml: () => (/* binding */ renderHtml),
  variablesUsed: () => (/* reexport */ variablesUsed)
});

// MODULE: external "fs"
var external_fs_namespaceFn = /*#__PURE__*/__webpack_require__.cw((module) => {
module.exports = require("fs");
});

// MODULE: external "path"
var external_path_namespaceFn = /*#__PURE__*/__webpack_require__.cw((module) => {
module.exports = require("path");
});

;// external "react"
const external_react_namespaceObject = require("react");
;// external "react-dom/server"
const server_namespaceObject = require("react-dom/server");
;// ./src/template-builder/version.ts
const PUCK_VERSION = "0.23.0";
// Raise it when a design can hold something an older renderer would leave out or print wrongly (a new block, a new
// setting that changes the print). The builder and the print service install this package separately.
const SCHEMA_VERSION = 1;
// Designs saved before schema_version existed are version 1.
const schemaOf = (design) => Number(design?.schema_version) || 1;
// The version to save with a design: an older builder never marks a newer design as its own.
const schemaToSave = (opened) => Math.max(SCHEMA_VERSION, schemaOf(opened));
function assertRenderable(design) {
    const schema = schemaOf(design);
    if (schema > SCHEMA_VERSION)
        throw new Error(`This template was made with a newer builder (design version ${schema}) than this renderer supports (${SCHEMA_VERSION}); update editor-hub where it prints`);
}

;// external "react/jsx-runtime"
const jsx_runtime_namespaceObject = require("react/jsx-runtime");
;// ./src/template-builder/pages.ts
const PAGE_BREAK = "PageBreak";
const SHARED_TYPES = (/* unused pure expression or super */ null && (["Header", "Footer", "Watermark", "Stamp", "MarginText"]));
const rulesOf = (c) => (c.props.rules || {});
// A block that prints on every page (or on a set of pages) instead of in the flow of one page.
const isShared = (c) => SHARED_TYPES.includes(c.type) || ["every", "not_first", "last"].includes(rulesOf(c).print_on ?? "");
// How many pages the design has.
const pageCount = (content) => content.filter((c) => c.type === PAGE_BREAK).length + 1;
// The page (1-based) of each root block, in order. A Page break belongs to the page it starts.
function pageNumbers(content) {
    let page = 1;
    return content.map((c) => {
        if (c.type === PAGE_BREAK)
            page += 1;
        return page;
    });
}
// Whether a block limited with "Apply to all pages" off prints on this page. No list = every page.
const onDesignPage = (rules, page) => !rules?.pages || rules.pages.includes(page);
const isBlock = (node) => !!node && typeof node === "object" && "type" in node && "props" in node && typeof node.props === "object";
// Every block, nested ones too (inside a Header, Footer or columns), in order.
function eachBlock(node, fn) {
    if (Array.isArray(node))
        node.forEach((n) => eachBlock(n, fn));
    else if (node && typeof node === "object") {
        if (isBlock(node))
            fn(node);
        Object.values(node).forEach((v) => typeof v === "object" && eachBlock(v, fn));
    }
}
// The page lists of all blocks that have one, nested ones (e.g. a letterhead inside the Header) included: id → pages.
function pageLists(content) {
    const out = {};
    eachBlock(content, (c) => {
        const list = rulesOf(c).pages;
        if (list)
            out[String(c.props.id)] = list;
    });
    return out;
}
// Whether any block, nested ones included, uses a page list, so the pages need measuring one by one.
const usesPageLists = (content) => Object.keys(pageLists(content)).length > 0;
// A copy with every page list (nested ones too) dropping `page` and moving later pages up one.
function withoutPage(node, page) {
    if (Array.isArray(node))
        return node.map((n) => withoutPage(n, page));
    if (!node || typeof node !== "object")
        return node;
    const out = {};
    for (const [k, v] of Object.entries(node))
        out[k] = withoutPage(v, page);
    if (isBlock(out)) {
        const list = rulesOf(out).pages;
        if (list)
            out.props = { ...out.props, rules: { ...rulesOf(out), pages: list.filter((p) => p !== page).map((p) => (p > page ? p - 1 : p)) } };
    }
    return out;
}
// Adds an empty page at the end: a Page break after the last block.
function addPage(content, id) {
    return [...content, { type: PAGE_BREAK, props: { id, style: {}, rules: {} } }];
}
// Deletes page `page`: its own blocks and the Page break that starts it (for page 1, the first break). Shared blocks
// (header, footer, letterhead, every-page blocks) stay; their page lists drop the page and later pages move up one.
function deletePage(content, page) {
    const total = pageCount(content);
    if (total < 2 || page < 1 || page > total)
        return content;
    const numbers = pageNumbers(content);
    // The break that goes away: the one starting this page, or for page 1 the one starting page 2.
    const breakIndex = content.findIndex((c, i) => c.type === PAGE_BREAK && numbers[i] === (page === 1 ? 2 : page));
    const kept = content.filter((c, i) => i !== breakIndex && (isShared(c) || c.type === PAGE_BREAK || numbers[i] !== page));
    return withoutPage(kept, page);
}
// Where the block with this id sits, for the breadcrumb: its page, or "all" for a header, footer or other shared block
// (and anything inside one). Blocks inside columns or bands count as their root block. null = not found.
function pageOfBlock(content, id) {
    if (!id)
        return null;
    const has = (node) => {
        if (!node || typeof node !== "object")
            return false;
        if (Array.isArray(node))
            return node.some(has);
        const o = node;
        if (o.props?.id === id)
            return true;
        return Object.values(node).some((v) => typeof v === "object" && has(v));
    };
    const numbers = pageNumbers(content);
    const i = content.findIndex(has);
    if (i < 0)
        return null;
    return isShared(content[i]) ? "all" : numbers[i];
}
// The label under a canvas sheet. When every sheet is its own page it is "Page 2 of 3"; when a page runs long, the
// sheets say which page (Add page) they belong to, as the toolbar, Delete page and the breadcrumb count pages.
function sheetLabel(sheetPages, i) {
    const total = sheetPages.length;
    if (sheetPages.every((d, n) => d === n + 1))
        return `Page ${i + 1} of ${total}`;
    const page = sheetPages[i] ?? i + 1;
    return `Page ${page}${i > 0 && sheetPages[i - 1] === page ? " (continued)" : ""} · sheet ${i + 1} of ${total}`;
}

;// ./src/template-builder/cellFocus.ts
// What is being edited on the canvas, shared by the canvas, the block bar and the panel, so all of them show and act on
// the same thing. Tiny stores: no React or DOM needed.
function store(same, initial) {
    let current = initial;
    const listeners = new Set();
    return {
        get: () => current,
        set(next) {
            if (same(current, next))
                return;
            current = next;
            listeners.forEach((l) => l());
        },
        subscribe(listener) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
}
const cellFocus = store((a, b) => a?.tableId === b?.tableId && a?.r === b?.r && a?.c === b?.c, null);
const columnFocus = store((a, b) => a?.id === b?.id && a?.c === b?.c, null);
const textEditing = store((a, b) => a?.id === b?.id && a?.start === b?.start && a?.row === b?.row && a?.open === b?.open, null);
// How many sheets the editing canvas shows (canvasPages.ts), for the toolbar's page count: a page that runs long fills
// more than one sheet.
const canvasSheets = store((a, b) => a === b, 1);

;// external "react-dom"
const external_react_dom_namespaceObject = require("react-dom");
;// ./src/template-builder/grid.ts
// Rows and cells copied from a spreadsheet: lines of tab-separated text. Leading spaces stay: they indent the text.
const parseClipboardTable = (text) => text
    .replace(/\r/g, "")
    .replace(/\n$/, "")
    .split("\n")
    .map((line) => line.split("\t").map((c) => c.trimEnd()));
// Header rows, the repeating rows and the sub-row are row numbers, so they move with an added or removed row.
function shiftRowIndexes(ix, at, delta) {
    const move = (i) => (delta > 0 ? (i >= at ? i + 1 : i) : i > at ? i - 1 : i);
    const repeat_from = move(ix.repeat_from);
    return {
        header_rows: at < ix.header_rows ? Math.max(0, ix.header_rows + delta) : ix.header_rows,
        repeat_from,
        repeat_to: delta > 0 ? move(ix.repeat_to) : ix.repeat_to >= at ? Math.max(repeat_from, ix.repeat_to - 1) : ix.repeat_to,
        ...(ix.sub_row !== undefined ? { sub_row: move(ix.sub_row) } : {}),
        // The subtotal row moves with its row and is cleared when that row is deleted.
        ...(ix.group_total_row !== undefined && ix.group_total_row >= 0
            ? { group_total_row: delta < 0 && ix.group_total_row === at ? -1 : move(ix.group_total_row) }
            : {}),
    };
}
function insertRow(rows, columns, at) {
    return [...rows.slice(0, at), { cells: Array(columns).fill("") }, ...rows.slice(at)];
}
function deleteRow(rows, at) {
    return rows.filter((_, i) => i !== at);
}
// ---- Column spans (list formats): spans[c] is how many columns cell c covers; 0 marks a covered cell.
function spanCells(row, columns) {
    const out = [];
    for (let c = 0; c < columns;) {
        const span = Math.max(1, Math.min(row.spans?.[c] || 1, columns - c));
        out.push({ c, span });
        c += span;
    }
    return out;
}
const cleanSpans = (spans) => (spans.some((s) => s !== 1) ? spans : undefined);
function withSpans(row, spans) {
    const next = { ...row };
    if (spans)
        next.spans = spans;
    else
        delete next.spans;
    return next;
}
// Makes cell c cover n columns. The cells it now covers keep their text, but it is not printed.
function setSpan(row, columns, c, n) {
    const spans = Array(columns).fill(1);
    spanCells(row, columns).forEach((s) => {
        spans[s.c] = s.span;
        for (let i = s.c + 1; i < s.c + s.span; i++)
            spans[i] = 0;
    });
    // Free the old span of c, then cover the next n - 1 cells, splitting any span they started.
    const old = spans[c] || 1;
    for (let i = c + 1; i < c + old; i++)
        spans[i] = 1;
    const span = Math.max(1, Math.min(n, columns - c));
    spans[c] = span;
    for (let i = c + 1; i < c + span; i++) {
        const own = spans[i];
        spans[i] = 0;
        if (own > 1 && i + own > c + span)
            for (let k = c + span; k < i + own; k++)
                spans[k] = 1;
    }
    return withSpans(row, cleanSpans(spans));
}
function insertColumn(rows, at) {
    return rows.map((row) => {
        let spans = row.spans;
        if (spans) {
            const anchor = spanCells(row, row.cells.length).find((s) => s.c < at && at < s.c + s.span);
            spans = [...spans.slice(0, at), anchor ? 0 : 1, ...spans.slice(at)];
            if (anchor)
                spans[anchor.c] = anchor.span + 1;
        }
        return withSpans({
            ...row,
            cells: [...row.cells.slice(0, at), "", ...row.cells.slice(at)],
            ...(row.styles ? { styles: [...row.styles.slice(0, at), null, ...row.styles.slice(at)] } : {}),
        }, spans && cleanSpans(spans));
    });
}
function deleteColumn(rows, at) {
    return rows.map((row) => {
        let spans = row.spans ? [...row.spans] : undefined;
        let cells = [...row.cells];
        const styles = row.styles ? [...row.styles] : undefined;
        if (spans) {
            const s = spanCells(row, row.cells.length).find((x) => x.c <= at && at < x.c + x.span);
            if (s && s.span > 1) {
                // The span loses one column; if its first column goes, the next column takes over its text and style.
                if (s.c === at) {
                    spans[at + 1] = s.span - 1;
                    cells[at + 1] = cells[at];
                    if (styles)
                        styles[at + 1] = styles[at];
                }
                else
                    spans[s.c] = s.span - 1;
            }
            spans = spans.filter((_, j) => j !== at);
        }
        cells = cells.filter((_, j) => j !== at);
        return withSpans({ ...row, cells, ...(styles ? { styles: styles.filter((_, j) => j !== at) } : {}) }, spans && cleanSpans(spans));
    });
}
// Relative widths ("20,30,50") move with an added or removed column; a new column gets the average share. Widths
// that do not match the column count are left as they are (they are not used).
function shiftWidths(widths, columns, at, delta) {
    const parts = (widths || "").split(",").map((w) => Number(w.trim()));
    if (!widths || parts.length !== columns || !parts.every((w) => Number.isFinite(w) && w > 0))
        return widths;
    if (delta === -1)
        return parts.filter((_, j) => j !== at).join(",");
    const avg = Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) / 100;
    return [...parts.slice(0, at), avg, ...parts.slice(at)].join(",");
}
// Column settings move with an added or removed column.
function shiftColumns(cols, at, delta) {
    if (!cols)
        return cols;
    return delta > 0 ? [...cols.slice(0, at), null, ...cols.slice(at)] : cols.filter((_, j) => j !== at);
}
// Applies a style change to every cell of a range, creating the styles list where a row has none.
function styleRange(rows, range, patch) {
    return rows.map((row, r) => {
        if (r < range.r1 || r > range.r2)
            return row;
        const styles = Array.from({ length: row.cells.length }, (_, c) => row.styles?.[c] ?? null);
        for (let c = range.c1; c <= Math.min(range.c2, row.cells.length - 1); c++)
            styles[c] = patch(styles[c]);
        return { ...row, styles };
    });
}
// What a grid cell shows while it isn't being edited: field labels instead of raw keys, one line.
function cellPreview(text, label) {
    const named = (key) => label(key) ?? key;
    return text
        .replace(/\{(=?)([^{}]*)\}/g, (_, formula, body) => formula ? `= ${body.trim().replace(/[a-z_]+\.[a-z_0-9.]+/g, named)}` : named(body.trim()))
        .replace(/\n/g, " ↵ ");
}
function rowSplit(row) {
    const n = Math.max(1, row.cells.length);
    const s = row.split;
    return s && s.length === n && s.every((w) => w > 0) ? s : Array(n).fill(1);
}
// Every box edge of every row becomes a column edge, so each box spans whole columns.
function fixedLayout(rows) {
    const edges = new Set([0, 10000]);
    const rowEdges = rows.map((row) => {
        const split = rowSplit(row);
        const total = split.reduce((x, y) => x + y, 0);
        let at = 0;
        return split.map((w) => {
            at += w;
            const e = Math.round((at / total) * 10000);
            edges.add(e);
            return e;
        });
    });
    const sorted = [...edges].sort((a, b) => a - b);
    const widths = sorted.slice(1).map((e, i) => (e - sorted[i]) / 100);
    const spans = rowEdges.map((ends) => {
        let from = 0;
        return ends.map((e) => {
            const span = sorted.indexOf(e) - sorted.indexOf(from);
            from = e;
            return span;
        });
    });
    return { widths, spans };
}
function boxesToColumns(rows) {
    const { widths, spans } = fixedLayout(rows);
    return {
        columns: widths.length,
        widths,
        rows: rows.map((row, r) => {
            const cells = [];
            const styles = [];
            const rowSpans = [];
            spans[r].forEach((span, b) => {
                cells.push(row.cells[b] ?? "", ...Array(span - 1).fill(""));
                styles.push(row.styles?.[b] ?? null, ...Array(span - 1).fill(null));
                rowSpans.push(span, ...Array(span - 1).fill(0));
            });
            const next = { cells, ...(row.height_mm ? { height_mm: row.height_mm } : {}) };
            if (row.styles)
                next.styles = styles;
            return withSpans(next, cleanSpans(rowSpans));
        }),
    };
}
function normalizeTable(p) {
    const grid = p.grid;
    if (!grid)
        return p;
    const rowsIn = grid.rows;
    // Interim Fixed-grid boxes → one cell per column with spans; the box widths become relative column widths.
    if (!Array.isArray(grid.merges) && rowsIn.some((r) => r.split)) {
        const out = boxesToColumns(rowsIn);
        return { ...p, grid: { columns: out.columns, rows: out.rows }, widths: out.widths.join(",") };
    }
    if (!Array.isArray(grid.merges))
        return p;
    const merges = grid.merges;
    const columns = Math.max(1, grid.columns);
    // A horizontal merge becomes a span on each row it covered; a merge going down is dropped (its text is in the top
    // cell; the cells under it were empty).
    const rows = grid.rows.map((row, r) => {
        const cells = Array.from({ length: columns }, (_, c) => row.cells[c] ?? "");
        const spans = Array(columns).fill(1);
        merges
            .filter((m) => m.cs > 1 && m.r <= r && r < m.r + m.rs)
            .forEach(({ c, cs }) => {
            spans[c] = Math.min(cs, columns - c);
            for (let i = c + 1; i < c + cs && i < columns; i++)
                spans[i] = 0;
        });
        return withSpans({ ...row, cells }, cleanSpans(spans));
    });
    const { merges: _drop, ...rest } = grid;
    return { ...p, grid: { ...rest, rows } };
}
// Converts every Table in a saved design (including tables inside header / footer slots). Returns the same object
// when nothing needed converting, so a design that is already current is never re-rendered.
function normalizeDesign(design) {
    const walk = (node) => {
        if (Array.isArray(node)) {
            const out = node.map(walk);
            return out.some((x, i) => x !== node[i]) ? out : node;
        }
        if (!node || typeof node !== "object")
            return node;
        const o = node;
        let next = o;
        for (const [k, v] of Object.entries(o)) {
            const w = walk(v);
            if (w !== v) {
                if (next === o)
                    next = { ...o };
                next[k] = w;
            }
        }
        if (next.type === "Table" && next.props && typeof next.props === "object") {
            const props = normalizeTable(next.props);
            if (props !== next.props) {
                if (next === o)
                    next = { ...o };
                next.props = props;
            }
        }
        return next;
    };
    return walk(design);
}
const ALIGN_NEXT = (/* unused pure expression or super */ null && ({ left: "center", center: "right", right: undefined }));
// The props to change, or null when the edit cannot be made (e.g. removing the last row).
function applyTableEdit(p, e) {
    const columns = Math.max(1, p.grid.columns);
    const rows = p.grid.rows.map((row) => ({ ...row, cells: Array.from({ length: columns }, (_, c) => row.cells[c] ?? "") }));
    const ix = {
        header_rows: p.header_rows,
        repeat_from: p.repeat_from,
        repeat_to: p.repeat_to,
        ...(p.sub_row !== undefined ? { sub_row: p.sub_row } : {}),
        ...(p.group_total_row !== undefined ? { group_total_row: p.group_total_row } : {}),
    };
    const grid = (next) => ({ ...p.grid, rows, ...next });
    const widthsAfter = (at, delta) => (p.widths ? { widths: shiftWidths(p.widths, columns, at, delta) } : {});
    switch (e.kind) {
        case "addRow":
            return { grid: grid({ rows: insertRow(rows, columns, e.at) }), ...shiftRowIndexes(ix, e.at, 1) };
        case "removeRow":
            return rows.length > 1 ? { grid: grid({ rows: deleteRow(rows, e.at) }), ...shiftRowIndexes(ix, e.at, -1) } : null;
        case "addCol":
            return { grid: grid({ columns: columns + 1, rows: insertColumn(rows, e.at), cols: shiftColumns(p.grid.cols, e.at, 1) }), ...widthsAfter(e.at, 1) };
        case "removeCol":
            return columns > 1 ? { grid: grid({ columns: columns - 1, rows: deleteColumn(rows, e.at), cols: shiftColumns(p.grid.cols, e.at, -1) }), ...widthsAfter(e.at, -1) } : null;
        case "bold":
        case "align": {
            const old = (rows[e.r]?.styles?.[e.c] ?? {});
            const patch = e.kind === "bold" ? { bold: !old.bold } : { align: ALIGN_NEXT[old.align ?? "left"] };
            return {
                grid: grid({
                    rows: styleRange(rows, { r1: e.r, r2: e.r, c1: e.c, c2: e.c }, (s) => {
                        const next = { ...(s || {}), ...patch };
                        Object.keys(next).forEach((k) => (next[k] === undefined || next[k] === false) && delete next[k]);
                        return Object.keys(next).length ? next : null;
                    }),
                }),
            };
        }
        case "span":
            return { grid: grid({ rows: rows.map((row, r) => (r === e.r ? setSpan(row, columns, e.c, e.n) : row)) }) };
        case "style": {
            if (!rows[e.r] || e.c >= columns)
                return null;
            return {
                grid: grid({
                    rows: styleRange(rows, { r1: e.r, r2: e.r, c1: e.c, c2: e.c }, (s) => {
                        const next = { ...(s || {}), ...e.patch };
                        Object.keys(next).forEach((k) => (next[k] === undefined || next[k] === false || next[k] === "") && delete next[k]);
                        return Object.keys(next).length ? next : null;
                    }),
                }),
            };
        }
        case "height": {
            if (!rows[e.r])
                return null;
            const mm = Math.max(0, Math.round(e.mm * 10) / 10);
            return {
                grid: grid({
                    rows: rows.map((row, r) => {
                        if (r !== e.r)
                            return row;
                        const next = { ...row };
                        if (mm > 0)
                            next.height_mm = mm;
                        else
                            delete next.height_mm;
                        return next;
                    }),
                }),
            };
        }
        case "repeat": {
            if (!rows[e.r])
                return null;
            if (!e.list)
                return { grid: grid({}), repeat_list: "" };
            return {
                grid: grid({}),
                repeat_list: e.list,
                repeat_from: e.r,
                repeat_to: e.r,
                header_rows: Math.min(p.header_rows, e.r),
                ...(p.format === "fixed" ? { format: "rows" } : {}),
            };
        }
        case "text":
            if (!rows[e.r] || e.c >= columns)
                return null;
            return { grid: grid({ rows: rows.map((row, r) => (r === e.r ? { ...row, cells: row.cells.map((t, c) => (c === e.c ? e.text : t)) } : row)) }) };
    }
}
// ---- Too-wide tables
const MIN_COLUMN_MM = 15;
// Column parts of a too-wide table: the visible columns packed into the page width in order; parts after the first
// repeat the first repeat_columns columns. One part when it fits or splitting is off.
function wideChunks(p, visible, printable) {
    if (p.wide?.when_too_wide !== "split" || !printable || p.format === "transposed")
        return [visible];
    const mm = (c) => p.grid.cols?.[c]?.width_mm || p.grid.cols?.[c]?.min_width_mm || MIN_COLUMN_MM;
    const maxCols = p.wide.max_columns && p.wide.max_columns > 0 ? p.wide.max_columns : Infinity;
    if (visible.reduce((s, c) => s + mm(c), 0) <= printable && visible.length <= maxCols)
        return [visible];
    const repeat = visible.slice(0, Math.max(0, Math.min(p.wide.repeat_columns ?? 1, visible.length - 1)));
    const repeatMm = repeat.reduce((s, c) => s + mm(c), 0);
    // Repeating is dropped when the repeated columns leave no room. "Show at most N columns" caps each part with the
    // repeated columns included, so they leave room for at least one other.
    const keep = (repeatMm < printable * 0.6 ? repeat : []).slice(0, Number.isFinite(maxCols) ? Math.max(0, maxCols - 1) : undefined);
    const room = printable - keep.reduce((s, c) => s + mm(c), 0);
    const rest = visible.filter((c) => !keep.includes(c));
    const chunks = [];
    let cur = [];
    let used = 0;
    const perPart = Math.max(1, maxCols - keep.length);
    rest.forEach((c) => {
        if (cur.length && (used + mm(c) > room || cur.length >= perPart)) {
            chunks.push(cur);
            cur = [];
            used = 0;
        }
        cur.push(c);
        used += mm(c);
    });
    if (cur.length)
        chunks.push(cur);
    return chunks.map((ch) => [...keep, ...ch]);
}
// ---- Dragging a column border on the canvas
// Moves the border before column `index` by `delta` px: the columns on either side change, the rest stay. Neither
// column goes below min px.
function resizeWidths(widths, index, delta, min = 12) {
    if (index <= 0 || index >= widths.length)
        return widths;
    const left = widths[index - 1];
    const right = widths[index];
    const d = Math.max(min - left, Math.min(right - min, delta));
    return widths.map((w, i) => (i === index - 1 ? w + d : i === index ? w - d : w));
}
// Widths in px as relative percentages that add up to 100 (for the table's "Column widths" or a row of columns).
function toPercents(widths) {
    const total = widths.reduce((a, b) => a + b, 0) || 1;
    const pct = widths.map((w) => Math.round((w / total) * 1000) / 10);
    const drift = Math.round((100 - pct.reduce((a, b) => a + b, 0)) * 10) / 10;
    pct[pct.length - 1] = Math.round((pct[pct.length - 1] + drift) * 10) / 10;
    return pct;
}
// Relative column widths (any units) with minimum widths in mm on a printable width: columns below their minimum are
// raised to it and the others give up the space in proportion. Returns percentages; unchanged when nothing is below.
function applyMinWidths(rel, minMm, printableMm) {
    const total = rel.reduce((a, b) => a + b, 0) || 1;
    let mm = rel.map((w) => (w / total) * printableMm);
    for (let pass = 0; pass < rel.length; pass++) {
        const short = mm.map((w, i) => (minMm[i] ?? 0) - w);
        const need = short.reduce((a, d) => a + Math.max(0, d), 0);
        if (need <= 0.01)
            break;
        const free = mm.map((w, i) => (short[i] < 0 ? w - (minMm[i] ?? 0) : 0));
        const spare = free.reduce((a, b) => a + b, 0);
        if (spare <= 0)
            break;
        const take = Math.min(need, spare);
        mm = mm.map((w, i) => (short[i] > 0 ? minMm[i] : w - (free[i] / spare) * take));
    }
    return mm.map((w) => (w / printableMm) * 100);
}
// The grid with every repeating column copied once per item (none when the list is empty). A cell spanning over a
// repeating column spans all of its copies. Relative widths repeat with their columns. null when nothing repeats.
function expandColumns(grid, widths, listItems) {
    const n = grid.columns;
    const lists = Array.from({ length: n }, (_, c) => grid.cols?.[c]?.repeat_list || "");
    if (!lists.some(Boolean))
        return null;
    const itemsOf = lists.map((key) => (key ? listItems(key) : null));
    const count = itemsOf.map((items) => (items ? items.length : 1));
    const src = [];
    const items = [];
    for (let c = 0; c < n; c++) {
        if (itemsOf[c])
            itemsOf[c].forEach((item) => (src.push(c), items.push(item)));
        else
            src.push(c), items.push(undefined);
    }
    const rows = grid.rows.map((row) => {
        const cells = [];
        const styles = [];
        const spans = [];
        spanCells(row, n).forEach(({ c, span }) => {
            const wide = Array.from({ length: span }, (_, k) => count[c + k]).reduce((a, b) => a + b, 0);
            if (!wide)
                return;
            const text = row.cells[c] ?? "";
            const style = (row.styles?.[c] ?? null);
            if (span === 1 && lists[c]) {
                for (let k = 0; k < wide; k++)
                    (cells.push(text), styles.push(style), spans.push(1));
                return;
            }
            cells.push(text);
            styles.push(style);
            spans.push(wide);
            for (let k = 1; k < wide; k++)
                (cells.push(""), styles.push(null), spans.push(0));
        });
        const next = { ...row, cells };
        if (styles.some(Boolean))
            next.styles = styles;
        else
            delete next.styles;
        if (spans.some((s) => s !== 1))
            next.spans = spans;
        else
            delete next.spans;
        return next;
    });
    const cols = grid.cols ? src.map((c) => (grid.cols[c] ? (({ repeat_list: _r, ...rest }) => (Object.keys(rest).length ? rest : null))(grid.cols[c]) : null)) : undefined;
    const typed = (widths || "").split(",").map((w) => w.trim());
    const expandedWidths = typed.length === n && typed.every((w) => Number(w) > 0) ? src.map((c) => typed[c]).join(",") : "";
    return { grid: { ...grid, columns: src.length, rows, ...(cols ? { cols } : {}) }, widths: expandedWidths, src, items };
}

;// ./src/template-builder/pager.ts
const WHOLE = { from: 0, to: Number.MAX_SAFE_INTEGER, continued: false, continues: false };
// A … Z, AA, AB …: annexures and table columns.
const letterAt = (i) => (i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(64 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);
const bandCase = (index, total) => (total === 1 ? "single" : index === 0 ? "first" : index === total - 1 ? "last" : "middle");
function planPages(input, m) {
    const { usable, minLeft, contText, blocks, pagedBands } = input;
    const h = m.height;
    const bands = (id, designPage) => h(pagedBands ? `bands-${id}-p${designPage}` : `bands-${id}`);
    const indexed = blocks.map((b, index) => ({ ...b, index }));
    const every = indexed.filter((b) => b.printOn === "every");
    const notFirst = indexed.filter((b) => b.printOn === "not_first");
    const last = indexed.filter((b) => b.printOn === "last");
    const body = indexed.filter((b) => b.printOn === "once" || b.printOn === "first");
    const sum = (list) => list.reduce((s, b) => s + h(b.id), 0);
    const onDesign = (designPage) => (b) => !b.pages || b.pages.includes(designPage);
    // Until the content runs out, a page is the first or a middle one; the last page is checked at the end.
    const capacity = (pageIndex, designPage) => usable -
        bands(pageIndex === 0 ? "first" : "middle", designPage) -
        sum(every.filter(onDesign(designPage))) -
        (pageIndex > 0 ? sum(notFirst.filter(onDesign(designPage))) : 0);
    let designPage = 1;
    const pages = [{ items: [], designPage }];
    let left = capacity(0, designPage);
    const current = () => pages[pages.length - 1];
    const newPage = () => {
        pages.push({ items: [], designPage });
        left = capacity(pages.length - 1, designPage);
    };
    // A block that is never split: on this page if it fits, otherwise on the next one.
    const placeWhole = (item, height) => {
        if (current().items.length && height > left)
            newPage();
        current().items.push(item);
        left -= height;
    };
    const annexes = [];
    body.forEach((b) => {
        if (b.type === "PageBreak") {
            designPage += 1;
            newPage();
            return;
        }
        if (current().items.length && minLeft && left < minLeft)
            newPage();
        const t = b.table;
        // A too-wide table set to split: each column part prints in turn, the later ones from a new page.
        const parts = t ? m.parts(b.id) : 0;
        if (parts > 1) {
            for (let k = 0; k < parts; k++) {
                if (k > 0)
                    newPage();
                placeTable(b, undefined, 0, k);
            }
            return;
        }
        const overflows = !!t && t.annexWhenOverflowing && h(b.id) > left;
        if (t && (t.annexed || overflows)) {
            const letter = letterAt(annexes.length);
            const measured = m.table(b.id);
            const rows = measured?.rows ?? [];
            const head = measured?.head ?? 0;
            const note = h(`${b.id}:note`);
            // "Keep the first items here": rows up to the first row of item number maxItems + 1, or, when the table goes
            // to the annexure because it doesn't fit, the whole items that fit above the note.
            const starts = rows.map((r, i) => (r.item ? i : -1)).filter((i) => i >= 0);
            let cut = -1;
            if (t.keepFirst && overflows) {
                let room = left - head - note;
                let fit = 0;
                rows.forEach((r, i) => {
                    room -= r.h;
                    if (room >= 0)
                        fit = i + 1;
                });
                cut = [...starts].reverse().find((s) => s > 0 && s <= fit) ?? -1;
            }
            else if (t.keepFirst)
                cut = starts[Math.max(0, t.maxItems ?? 0)] ?? -1;
            const inPlace = (to) => head + rows.slice(0, to).reduce((s, r) => s + r.h, 0) + note;
            // Items kept in place are never split, so those that do not fit the page they print on go to the annexure too.
            if (cut > 0) {
                const room = current().items.length && inPlace(cut) > left ? capacity(pages.length, designPage) : left;
                if (inPlace(cut) > room)
                    cut = [...starts].reverse().find((s) => s > 0 && s < cut && inPlace(s) <= room) ?? -1;
            }
            if (cut > 0) {
                annexes.push({ b, letter, from: cut });
                placeWhole({ index: b.index, slice: { from: 0, to: cut, continued: false, continues: false, annex: { letter, role: "in_place" } } }, inPlace(cut));
                return;
            }
            annexes.push({ b, letter, from: 0 });
            placeWhole({ index: b.index, slice: { ...WHOLE, annex: { letter, role: "note" } } }, note);
            return;
        }
        if (!t) {
            placeWhole({ index: b.index }, h(b.id));
            return;
        }
        placeTable(b);
    });
    const lastIndex = pages.length - 1;
    const lastBands = bands(bandCase(lastIndex, pages.length + (annexes.length ? 1 : 0)), designPage) - bands(lastIndex === 0 ? "first" : "middle", designPage);
    const lastRoom = sum(last) + Math.max(0, lastBands);
    // Nothing to place needs no page, also when an over-long block left the page over-full (left below 0).
    if (lastRoom > 0 && lastRoom > left + 0.5)
        newPage();
    const bodyEnd = pages.length - 1;
    // Each annexure starts on a new page after the document, with its heading, and runs on like any long table.
    annexes.forEach(({ b, letter, from }) => {
        newPage();
        placeTable(b, letter, from);
    });
    // The annexures were placed with middle-page room, but the final page prints the last-page bands: when they do not
    // fit under the last annexure rows, the bands get a page of their own.
    const annexBands = bands("last", designPage) - bands("middle", designPage);
    if (annexes.length && annexBands > 0 && annexBands > left + 0.5)
        newPage();
    return { pages, bodyEnd };
    // Places a table, split between rows across pages. letterAtOf: as an annexure (its own measured box);
    // chunk: one column part of a too-wide table.
    function placeTable(b, letterAtOf, startRow = 0, chunk) {
        const key = chunk !== undefined ? `${b.id}#${chunk}` : letterAtOf ? `${b.id}:annex` : b.id;
        const full = h(key);
        const t = b.table;
        const measured = m.table(key);
        const rows = measured?.rows ?? [];
        const maxFirst = !letterAtOf && t.maxFirstPage && t.maxFirstPage > 0 && rows.length > t.maxFirstPage ? t.maxFirstPage : 0;
        const annex = (first) => ({
            ...(letterAtOf ? { annex: { letter: letterAtOf, role: "annex", first } } : {}),
            ...(chunk !== undefined ? { chunk } : {}),
        });
        // From startRow: an annexure whose first items print in place starts after them.
        const whole = () => letterAtOf || chunk !== undefined || startRow ? { index: b.index, slice: { ...WHOLE, from: startRow, ...annex(true) } } : { index: b.index };
        const wholeHeight = full - rows.slice(0, startRow).reduce((s, r) => s + r.h, 0);
        if (!startRow && !maxFirst && (full <= left || (!current().items.length && full <= capacity(pages.length - 1, designPage)))) {
            current().items.push(whole());
            left -= full;
            return;
        }
        if (!rows.length || t.keepTogether) {
            if (current().items.length)
                newPage();
            current().items.push(whole());
            left -= wholeHeight;
            return;
        }
        const head = measured?.head ?? 0;
        const heights = rows.map((r) => r.h);
        // A group heading, or an item with sub-items merged beside it, never ends a page.
        const isGroup = rows.map((r) => !!(r.group || r.keep));
        // Group headings do not count towards "most rows on the first page".
        const isHeading = rows.map((r) => !!r.group);
        const extra = full - head - heights.reduce((s, x) => s + x, 0);
        // The height of the kept-together run of rows (not group headings) that row i belongs to, its last row included.
        const keptRunHeight = (i) => {
            let start = i;
            while (start > 0 && isGroup[start - 1] && !isHeading[start - 1])
                start--;
            let end = i;
            while (end < heights.length - 1 && isGroup[end] && !isHeading[end])
                end++;
            return heights.slice(start, end + 1).reduce((s, x) => s + x, 0);
        };
        const cont = t.repeating ? contText : 0;
        const keepN = Math.max(1, Math.floor(t.keepRows ?? 1));
        let from = startRow;
        while (from < heights.length) {
            const continued = from > 0;
            let room = left - extra - (continued && t.repeatHeader ? head : continued ? 0 : head) - (continued ? cont : 0);
            let to = from;
            let counted = 0;
            while (to < heights.length && (continued || !maxFirst || counted < maxFirst || isHeading[to]) && heights[to] <= room - (to + 1 < heights.length ? cont : 0)) {
                if (!isHeading[to])
                    counted++;
                room -= heights[to];
                to++;
            }
            // A group heading never ends a page: it moves to the next page with its first row. So does an item with
            // sub-items merged beside it, unless it is longer than a third of a page: it then splits, and the next page
            // prints its merged cells again (as a browser splits a long merged cell).
            const unorphan = () => {
                while (to < heights.length && to - 1 >= from && isGroup[to - 1]) {
                    if (!isHeading[to - 1] && keptRunHeight(to - 1) > capacity(pages.length - 1, designPage) / 3)
                        break;
                    to--;
                    room += heights[to];
                }
            };
            unorphan();
            // "Keep at least N rows together": too few rows at the bottom of a page move on with the rest, and too few
            // left for the next page pull rows over from this one.
            if (keepN > 1 && to < heights.length && to > from) {
                if (to - from < keepN) {
                    if (current().items.length)
                        to = from;
                }
                else if (heights.length - to < keepN) {
                    const back = Math.max(from + keepN, heights.length - keepN);
                    while (to > back) {
                        to--;
                        room += heights[to];
                    }
                    unorphan();
                }
            }
            if (to === from) {
                if (current().items.length) {
                    newPage();
                    continue;
                }
                // A row taller than a page leaves no room after it.
                room -= heights[from];
                to = from + 1;
            }
            current().items.push({ index: b.index, slice: { from, to, continued, continues: to < heights.length, ...annex(from === startRow) } });
            if (to < heights.length)
                newPage();
            else
                left = room;
            from = to;
        }
    }
}

;// ./src/template-builder/formula.ts
const FORMULA_FUNCTIONS = ["sum", "sum_by", "count", "min", "max", "avg", "round", "if", "days_between", "words", "words_intl", "upper", "convert", "lookup"];
function tokenize(src) {
    const out = [];
    let i = 0;
    while (i < src.length) {
        const c = src[i];
        if (/\s/.test(c)) {
            i++;
        }
        else if (/[0-9.]/.test(c)) {
            let j = i;
            while (j < src.length && /[0-9.]/.test(src[j]))
                j++;
            out.push({ t: "num", v: src.slice(i, j) });
            i = j;
        }
        else if (c === '"' || c === "'") {
            const j = src.indexOf(c, i + 1);
            if (j < 0)
                throw new Error("Unclosed text");
            out.push({ t: "str", v: src.slice(i + 1, j) });
            i = j + 1;
        }
        else if (/[A-Za-z_]/.test(c)) {
            let j = i;
            while (j < src.length && /[A-Za-z0-9_.]/.test(src[j]))
                j++;
            out.push({ t: "id", v: src.slice(i, j) });
            i = j;
        }
        else if (c === "(" || c === ")" || c === ",") {
            out.push({ t: c, v: c });
            i++;
        }
        else {
            const two = src.slice(i, i + 2);
            if ([">=", "<=", "!=", "=="].includes(two)) {
                out.push({ t: "op", v: two === "==" ? "=" : two });
                i += 2;
            }
            else if ("+-*/×÷<>=".includes(c)) {
                out.push({ t: "op", v: c === "×" ? "*" : c === "÷" ? "/" : c });
                i++;
            }
            else {
                throw new Error(`Unexpected "${c}"`);
            }
        }
    }
    return out;
}
function parseFormula(src) {
    const tokens = tokenize(src);
    let pos = 0;
    const peek = () => tokens[pos];
    const take = (t) => {
        const tok = tokens[pos];
        if (!tok || (t && tok.t !== t))
            throw new Error(`Expected ${t ?? "a value"}`);
        pos++;
        return tok;
    };
    const isOp = (...ops) => peek()?.t === "op" && ops.includes(peek().v);
    function comparison() {
        let a = additive();
        while (isOp(">", "<", ">=", "<=", "=", "!=")) {
            const op = take().v;
            a = { k: "bin", op, a, b: additive() };
        }
        return a;
    }
    function additive() {
        let a = multiplicative();
        while (isOp("+", "-")) {
            const op = take().v;
            a = { k: "bin", op, a, b: multiplicative() };
        }
        return a;
    }
    function multiplicative() {
        let a = unary();
        while (isOp("*", "/")) {
            const op = take().v;
            a = { k: "bin", op, a, b: unary() };
        }
        return a;
    }
    function unary() {
        if (isOp("-")) {
            take();
            return { k: "neg", a: unary() };
        }
        return primary();
    }
    function primary() {
        const tok = take();
        if (tok.t === "num")
            return { k: "num", v: Number(tok.v) };
        if (tok.t === "str")
            return { k: "str", v: tok.v };
        if (tok.t === "(") {
            const inner = comparison();
            take(")");
            return inner;
        }
        if (tok.t === "id") {
            if (peek()?.t === "(") {
                const fn = tok.v.toLowerCase();
                if (!FORMULA_FUNCTIONS.includes(fn))
                    throw new Error(`Unknown function ${tok.v}`);
                take("(");
                const args = [];
                if (peek()?.t !== ")") {
                    args.push(comparison());
                    while (peek()?.t === ",") {
                        take(",");
                        args.push(comparison());
                    }
                }
                take(")");
                return { k: "call", fn, args };
            }
            return { k: "ref", path: tok.v };
        }
        throw new Error("Unexpected token");
    }
    const node = comparison();
    if (pos < tokens.length)
        throw new Error("Unexpected text after the formula");
    return node;
}
const groupingLocale = (grouping) => (grouping === "international" ? "en-US" : "en-IN");
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// A list value from a record: anything that is not an array is an empty list, and items that are not objects are left out.
const listValue = (v) => (Array.isArray(v) ? v.filter((x) => !!x && typeof x === "object" && !Array.isArray(x)) : []);
const toNum = (v) => {
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) ? n : 0;
};
const isNumeric = (v) => typeof v === "number" || (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)));
// A quoted text always joins; a field value joins only when it is not a number (decimals often arrive as strings).
const isText = (n, v) => n.k === "str" || (typeof v === "string" && !isNumeric(v));
function listItems(path, scope) {
    const listKey = scope.listOf(path);
    if (listKey)
        return { items: listValue(scope.values[listKey]), field: path };
    const items = scope.values[path];
    return { items: listValue(items), field: "" };
}
function evalNode(node, scope) {
    switch (node.k) {
        case "num":
            return node.v;
        case "str":
            return node.v;
        case "ref":
            return scope.item && hasOwn(scope.item, node.path) ? scope.item[node.path] : hasOwn(scope.values, node.path) ? scope.values[node.path] : undefined;
        case "neg":
            return -toNum(evalNode(node.a, scope));
        case "bin": {
            const a = evalNode(node.a, scope);
            const b = evalNode(node.b, scope);
            switch (node.op) {
                case "+":
                    return isText(node.a, a) || isText(node.b, b) ? `${a ?? ""}${b ?? ""}` : toNum(a) + toNum(b);
                case "-":
                    return toNum(a) - toNum(b);
                case "*":
                    return toNum(a) * toNum(b);
                case "/":
                    return toNum(b) === 0 ? null : toNum(a) / toNum(b);
                case ">":
                    return toNum(a) > toNum(b);
                case "<":
                    return toNum(a) < toNum(b);
                case ">=":
                    return toNum(a) >= toNum(b);
                case "<=":
                    return toNum(a) <= toNum(b);
                case "=":
                    return String(a ?? "") === String(b ?? "");
                case "!=":
                    return String(a ?? "") !== String(b ?? "");
            }
            return null;
        }
        case "call": {
            const { fn, args } = node;
            // sum_by(amount, currency): one total per currency, e.g. "USD 2,700.00 + INR 22,500.00" for mixed charges.
            if (fn === "sum_by") {
                const [amount, group] = args;
                if (!amount || amount.k !== "ref" || !group || group.k !== "ref")
                    throw new Error("sum_by() needs an amount field and a currency field");
                const { items, field } = listItems(amount.path, scope);
                const totals = new Map();
                items.forEach((it) => {
                    const key = String((field ? it[group.path] : undefined) ?? scope.values[group.path] ?? "");
                    totals.set(key, (totals.get(key) ?? 0) + toNum(field ? it[field] : it));
                });
                return [...totals.entries()]
                    .map(([code, n]) => `${code ? `${code} ` : ""}${n.toLocaleString(groupingLocale(scope.grouping), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
                    .join(" + ");
            }
            if (["sum", "count", "min", "max", "avg"].includes(fn)) {
                const arg = args[0];
                if (!arg || arg.k !== "ref")
                    throw new Error(`${fn}() needs a field`);
                const { items, field } = listItems(arg.path, scope);
                if (fn === "count")
                    return items.length;
                const nums = items.map((it) => toNum(field ? it[field] : it));
                if (!nums.length)
                    return fn === "sum" ? 0 : null;
                if (fn === "sum")
                    return nums.reduce((s, n) => s + n, 0);
                if (fn === "min")
                    return Math.min(...nums);
                if (fn === "max")
                    return Math.max(...nums);
                return nums.reduce((s, n) => s + n, 0) / nums.length;
            }
            if (fn === "lookup") {
                // lookup(list, match_field, value, value_field): the value_field of the first item of list (the row item's
                // own list, or a record list) whose match_field equals value. For columns from data, e.g.
                // lookup(charge.rates, rate.type, type.code, rate.amount). Field arguments are names, not values.
                const [list, match, value, field] = args;
                const name = (n) => (n?.k === "ref" ? n.path : n?.k === "str" ? n.v : "");
                if (!list || list.k !== "ref" || !name(match) || !value || !name(field))
                    throw new Error("lookup() needs a list, a field to match, a value and the field to print");
                const fromItem = scope.item?.[list.path];
                const items = listValue(Array.isArray(fromItem) ? fromItem : scope.values[list.path]);
                const want = String(evalNode(value, scope) ?? "").toLowerCase();
                const hit = items.find((it) => String(it?.[name(match)] ?? "").toLowerCase() === want);
                return hit ? hit[name(field)] ?? null : null;
            }
            const v = args.map((a) => evalNode(a, scope));
            switch (fn) {
                case "round": {
                    const p = 10 ** toNum(v[1] ?? 0);
                    return Math.round(toNum(v[0]) * p) / p;
                }
                case "if":
                    return v[0] ? v[1] : v[2];
                case "days_between": {
                    const a = new Date(String(v[0])).getTime();
                    const b = new Date(String(v[1])).getTime();
                    return Number.isNaN(a) || Number.isNaN(b) ? null : Math.round((b - a) / 86400000);
                }
                case "words":
                    return amountInWords(toNum(v[0]));
                case "words_intl":
                    return amountInWordsIntl(toNum(v[0]), v[1] === undefined ? "" : String(v[1]));
                case "upper":
                    return String(v[0] ?? "").toUpperCase();
                case "convert": {
                    // convert(amount, from, to): through the company's rates in the record; no rate → empty, never a wrong number.
                    if (v[0] === null || v[0] === undefined || v[0] === "")
                        return null;
                    const out = scope.convert?.(toNum(v[0]), String(v[1] ?? ""), String(v[2] ?? "")) ?? null;
                    return out === null ? null : Math.round(out * 100) / 100;
                }
            }
            return null;
        }
    }
}
function evaluateFormula(src, scope) {
    try {
        return { value: evalNode(parseFormula(src), scope) };
    }
    catch (e) {
        return { value: null, error: e.message };
    }
}
// The formula with its fields' labels, for showing it. Every word is matched, with or without a dot, so a long one is
// read only once.
function fieldLabels(src, labelOf) {
    return src.replace(/[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z0-9_.]+)?/g, (k) => (k.includes(".") && labelOf(k)) || k);
}
function formulaRefs(src) {
    const refs = [];
    try {
        const walk = (n) => {
            if (n.k === "ref")
                refs.push(n.path);
            else if (n.k === "neg")
                walk(n.a);
            else if (n.k === "bin") {
                walk(n.a);
                walk(n.b);
            }
            else if (n.k === "call") {
                n.args.forEach(walk);
                // lookup() also takes its match and value fields as quoted names; they are read like any field.
                if (n.fn === "lookup")
                    [n.args[1], n.args[3]].forEach((a) => a?.k === "str" && a.v && refs.push(a.v));
            }
        };
        walk(parseFormula(src));
    }
    catch {
        // A formula that does not parse uses no fields.
    }
    return refs;
}
// The functions a formula calls (lower case, as the parser reads them).
function formulaFunctions(src) {
    const fns = [];
    try {
        const walk = (n) => {
            if (n.k === "neg")
                walk(n.a);
            else if (n.k === "bin") {
                walk(n.a);
                walk(n.b);
            }
            else if (n.k === "call") {
                fns.push(n.fn);
                n.args.forEach(walk);
            }
        };
        walk(parseFormula(src));
    }
    catch {
        // A formula that does not parse calls nothing.
    }
    return fns;
}
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function belowHundred(n) {
    return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}
function belowThousand(n) {
    const h = Math.floor(n / 100);
    const rest = n % 100;
    return [h ? `${ONES[h]} Hundred` : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" ");
}
// A whole number in crore, lakh and thousand; the crore part is itself counted this way (One Thousand Crore).
function indianWords(n) {
    const crore = Math.floor(n / 10000000);
    const lakh = Math.floor((n % 10000000) / 100000);
    const thousand = Math.floor((n % 100000) / 1000);
    return [crore ? `${indianWords(crore)} Crore` : "", lakh ? `${belowHundred(lakh)} Lakh` : "", thousand ? `${belowHundred(thousand)} Thousand` : "", belowThousand(n % 1000)].filter(Boolean).join(" ");
}
// Indian grouping (lakh, crore), as Indian business documents print amounts.
function amountInWords(amount) {
    if (!Number.isFinite(amount))
        return "";
    const negative = amount < 0;
    const abs = Math.abs(amount);
    // Rounded to paise first, so 1.999 is Two (not One and 100 paise).
    const minor = Math.round(abs * 100);
    const whole = Math.floor(minor / 100);
    const paise = minor % 100;
    if (whole === 0 && paise === 0)
        return "Zero Only";
    let text = indianWords(whole);
    if (paise)
        text += `${text ? " and " : ""}${belowHundred(paise)} Paise`;
    return `${negative ? "Minus " : ""}${text} Only`;
}
// International grouping (thousand, million, billion) with cents, e.g. "USD Two Thousand Four Hundred and Fifty Cents
// Only"; currency is the code or name printed first (optional).
function amountInWordsIntl(amount, currency = "") {
    if (!Number.isFinite(amount))
        return "";
    const negative = amount < 0;
    const abs = Math.abs(amount);
    const minor = Math.round(abs * 100);
    let whole = Math.floor(minor / 100);
    const cents = minor % 100;
    const parts = [];
    const scales = [
        [1e12, "Trillion"],
        [1e9, "Billion"],
        [1e6, "Million"],
        [1e3, "Thousand"],
    ];
    for (const [size, name] of scales) {
        const n = Math.floor(whole / size);
        if (n)
            parts.push(`${belowThousand(n)} ${name}`);
        whole %= size;
    }
    if (whole)
        parts.push(belowThousand(whole));
    let text = parts.join(" ") || (cents ? "" : "Zero");
    if (cents)
        text += `${text ? " and " : ""}${belowHundred(cents)} Cent${cents === 1 ? "" : "s"}`;
    return `${currency ? `${currency} ` : ""}${negative ? "Minus " : ""}${text} Only`;
}

;// ./src/template-builder/formats.ts
// Value formatting that needs no other module, so Node's test runner can load it directly.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SUFFIX = { 1: "st", 2: "nd", 3: "rd" };
const ordinal = (d) => (d % 100 >= 11 && d % 100 <= 13 ? `${d}th` : `${d}${SUFFIX[d % 10] ?? "th"}`);
const DATE_STYLES = ["date", "date_ordinal", "date_numeric", "datetime", "date_slash", "date_long", "date_us", "date_iso", "time"];
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/;
// Values arrive already in the tenant's time zone, so an ISO date or date-time prints the calendar date and clock time it
// holds, whatever the zone of the machine that prints it. Other shapes go through Date.
function dateParts(raw) {
    const m = ISO_DATE.exec(String(raw).trim());
    if (m) {
        const [y, mo, d, h, mi] = [+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0)];
        if (mo < 12 && d >= 1 && d <= 31 && h < 24 && mi < 60)
            return { y, mo, d, h, mi };
    }
    const date = new Date(String(raw));
    return Number.isNaN(date.getTime()) ? null : { y: date.getFullYear(), mo: date.getMonth(), d: date.getDate(), h: date.getHours(), mi: date.getMinutes() };
}
function formatDate(raw, style) {
    const p = dateParts(raw);
    if (!p)
        return String(raw);
    const pad = (n) => String(n).padStart(2, "0");
    const dd = pad(p.d);
    const mm = pad(p.mo + 1);
    const yyyy = p.y;
    const time = `${pad(p.h)}:${pad(p.mi)}`;
    switch (style) {
        case "date_ordinal":
            return `${ordinal(p.d)} ${MONTHS[p.mo]}, ${yyyy}`;
        case "date_numeric":
            return `${dd}-${mm}-${yyyy}`;
        case "date_slash":
            return `${dd}/${mm}/${yyyy}`;
        case "date_long":
            return `${dd} ${MONTHS_LONG[p.mo]} ${yyyy}`;
        case "date_us":
            return `${MONTHS[p.mo]} ${dd}, ${yyyy}`;
        case "date_iso":
            return `${yyyy}-${mm}-${dd}`;
        case "time":
            return time;
        case "datetime":
            return `${dd}-${MONTHS[p.mo]}-${yyyy} ${time}`;
        default:
            return `${dd}-${MONTHS[p.mo]}-${yyyy}`;
    }
}
function formatNumber(raw, minDecimals, maxDecimals, locale, grouping = true) {
    const n = Number(raw);
    if (Number.isNaN(n))
        return String(raw);
    return n.toLocaleString(locale, { minimumFractionDigits: minDecimals, maximumFractionDigits: maxDecimals, useGrouping: grouping });
}
// Rounds half away from zero (1.005 → 1.01, -2.5 → -3), once, at the end.
function roundMoney(n, decimals = 2) {
    const f = 10 ** decimals;
    return (Math.sign(n) * Math.round(Math.abs(n) * f + 1e-9)) / f;
}
function applyCase(text, c) {
    if (c === "upper")
        return text.toUpperCase();
    if (c === "lower")
        return text.toLowerCase();
    if (c === "title")
        return text.toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());
    return text;
}
// An amount in currency `from`, in currency `to`, through the base currency. null when a rate is missing.
function convertAmount(amount, from, to, rates, fromRate) {
    if (!from || !to)
        return null;
    if (from === to)
        return amount;
    const rf = fromRate && fromRate > 0 ? fromRate : rates[from];
    const rt = rates[to];
    if (!(rf > 0) || !(rt > 0))
        return null;
    return (amount * rf) / rt;
}
// Builds the rates from a list of { currency, to_base } items in the record (plus the base at 1).
function ratesFrom(list, base, currencyKey = "rate.currency", rateKey = "rate.to_base") {
    const rates = {};
    if (Array.isArray(list))
        list.forEach((r) => {
            const code = String(r?.[currencyKey] ?? "");
            const rate = Number(r?.[rateKey]);
            if (code && rate > 0)
                rates[code] = rate;
        });
    if (base)
        rates[String(base)] = 1;
    return rates;
}
// Where the record keeps the company's exchange rates and its base currency.
const RATES_KEY = "company.exchange_rates";
const BASE_CURRENCY_KEY = "company.default_currency";
const LIST_SEP = { comma: ", ", newline: "\n", slash: " / ", and: ", " };
const DEFAULT_LIST_MORE = "and {n} more";
// Joins list items, keeping only the first `max` and then "and N more". "and" joins the last two with " and ".
function joinList(items, opts = {}) {
    const shown = items.filter((x) => x !== "");
    const max = opts.list_max && opts.list_max > 0 ? opts.list_max : shown.length;
    const head = shown.slice(0, max);
    const rest = shown.length - head.length;
    const sep = LIST_SEP[opts.list_join ?? "comma"];
    let text = opts.list_join === "and" && !rest && head.length > 1 ? `${head.slice(0, -1).join(sep)} and ${head[head.length - 1]}` : head.join(sep);
    if (rest > 0)
        text += `${opts.list_join === "newline" ? "\n" : " "}${(opts.list_more || DEFAULT_LIST_MORE).replace(/\{n\}/g, String(rest))}`;
    return text;
}
const UNIT_OF = {
    KG: "kg", KGS: "kg", KILOGRAM: "kg", KILOGRAMS: "kg",
    LB: "lb", LBS: "lb", POUND: "lb", POUNDS: "lb",
    MT: "mt", MTS: "mt", TONNE: "mt", TONNES: "mt", MTON: "mt",
    CBM: "cbm", M3: "cbm", "M³": "cbm",
    CFT: "cft", FT3: "cft", "FT³": "cft",
};
const UNIT_LABEL = { kg: "KGS", lb: "LBS", mt: "MTS", cbm: "CBM", cft: "CFT" };
// Each unit in its base unit (kg for weight, cbm for volume).
const IN_BASE = {
    kg: { kind: "weight", f: 1 },
    lb: { kind: "weight", f: 0.45359237 },
    mt: { kind: "weight", f: 1000 },
    cbm: { kind: "volume", f: 1 },
    cft: { kind: "volume", f: 0.028316846592 },
};
// "KGS", "lbs", "MT" … → the unit, or undefined.
const unitOf = (text) => UNIT_OF[String(text ?? "").trim().toUpperCase()] ?? (["kg", "lb", "mt", "cbm", "cft"].includes(String(text)) ? text : undefined);
// The value in the target unit and its label, or null when the units are not both weights or both volumes.
function convertUnit(value, unit, to) {
    const from = unitOf(unit);
    if (!from)
        return null;
    if (from === to)
        return { value, unit: UNIT_LABEL[to] };
    const a = IN_BASE[from];
    const b = IN_BASE[to];
    return a.kind === b.kind ? { value: (value * a.f) / b.f, unit: UNIT_LABEL[to] } : null;
}
const zeroText = (opts) => (opts?.zero === "empty" ? "" : opts?.zero === "dash" ? "–" : null);

;// ./src/template-builder/values.ts


const CONDITION_OPS = [
    { value: "is", label: "is", needsValue: true },
    { value: "is_not", label: "is not", needsValue: true },
    { value: "in", label: "is one of (a, b)", needsValue: true },
    { value: "is_empty", label: "is empty", needsValue: false },
    { value: "is_not_empty", label: "has a value", needsValue: false },
    { value: "greater_than", label: "is more than", needsValue: true },
    { value: "less_than", label: "is less than", needsValue: true },
    { value: "is_true", label: "is Yes", needsValue: false },
    { value: "is_false", label: "is No", needsValue: false },
];
const PRINT_ON = [
    { value: "once", label: "Once, where it is placed" },
    { value: "every", label: "Every page (repeats at the top)" },
    { value: "first", label: "First page only" },
    { value: "not_first", label: "Pages 2 onwards (top)" },
    { value: "last", label: "Last page only (bottom)" },
];
const TOKEN = /\{(=[^{}]+|[^{}\s]+)\}/g;
const OPTION_PREFIX = "option.";
const TYPE_QUANTITY = ["Container type", "Quantity"];
function buildIndex(groups, system = [], printOptions = []) {
    const index = {};
    const add = (v, groupLabel, listKey) => {
        index[v.key] = { ...v, groupLabel, listKey };
        if (v.type === "list")
            (v.fields || []).forEach((f) => add(f, `${groupLabel} › ${v.label}`, v.key));
    };
    groups.forEach((g) => g.variables.forEach((v) => add(v, g.label)));
    system.forEach((v) => add(v, "Document"));
    optionVariables(printOptions).forEach((v) => add(v, "Print options"));
    return index;
}
// Print options become variables named option.<id>, so text, rules and tables can use them.
function optionVariables(options) {
    return options.map((o) => {
        const key = `${OPTION_PREFIX}${o.id}`;
        if (o.type === "table_input" || o.type === "type_quantity")
            return {
                key,
                label: o.label,
                type: "list",
                origin: "print_form",
                fields: (o.type === "type_quantity" ? TYPE_QUANTITY : o.columns || []).map((c, i) => ({ key: `${key}.c${i + 1}`, label: c, type: "text", example: `${c} 1` })),
            };
        return {
            key,
            label: o.label,
            type: o.type === "yes_no" || o.type === "landscape" ? "boolean" : o.multiline ? "multiline" : "text",
            origin: "print_form",
            example: o.default,
        };
    });
}
function optionDefaults(options) {
    return Object.fromEntries(options.map((o) => [
        o.id,
        o.default ?? (o.type === "yes_no" || o.type === "landscape" ? false : ["table_input", "type_quantity", "record_picker"].includes(o.type) ? [] : ""),
    ]));
}
function exampleValues(index) {
    const values = {};
    Object.values(index).forEach((v) => {
        if (v.listKey)
            return;
        if (v.type === "list") {
            const item = {};
            (v.fields || []).forEach((f) => (item[f.key] = f.example));
            values[v.key] = [item, { ...item }];
        }
        else if (v.example !== undefined) {
            values[v.key] = v.example;
        }
    });
    return values;
}
const variableLabel = (index, key) => index[key] ? `${index[key].groupLabel} › ${index[key].label}` : key;
const isEmpty = (v) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
function lookup(values, key, item) {
    if (item && hasOwn(item, key))
        return item[key];
    if (hasOwn(values, key))
        return values[key];
    if (key.endsWith(".count")) {
        const list = values[key.slice(0, -6)];
        return Array.isArray(list) ? list.length : 0;
    }
    return undefined;
}
const VALUE_FORMATS = (/* unused pure expression or super */ null && ([
    { value: "auto", label: "Default for the field type" },
    { value: "date", label: "Date · 02-Nov-2026" },
    { value: "date_ordinal", label: "Date · 2nd Nov, 2026" },
    { value: "date_numeric", label: "Date · 02-11-2026" },
    { value: "date_slash", label: "Date · 02/11/2026" },
    { value: "date_long", label: "Date · 02 November 2026" },
    { value: "date_us", label: "Date · Nov 02, 2026" },
    { value: "date_iso", label: "Date · 2026-11-02" },
    { value: "datetime", label: "Date and time · 02-Nov-2026 18:00" },
    { value: "time", label: "Time · 18:00" },
    { value: "number", label: "Number · 1,23,456.5 (Indian)" },
    { value: "number_intl", label: "Number · 123,456.5 (international)" },
    { value: "number_plain", label: "Number · 123456.5 (no commas)" },
    { value: "amount", label: "Amount · INR 1,23,456.00" },
    { value: "amount_intl", label: "Amount · USD 123,456.00" },
    { value: "amount_no_code", label: "Amount · 1,23,456.00 (no currency)" },
    { value: "amount_intl_no_code", label: "Amount · 123,456.00 (no currency)" },
    { value: "words", label: "Amount in words (Indian: lakh, crore, paise)" },
    { value: "words_intl", label: "Amount in words (international: million, cents)" },
    { value: "upper", label: "UPPER CASE" },
    { value: "lower", label: "lower case" },
    { value: "title", label: "Title Case" },
]));
// The print date the host gives with the values, in the tenant's time zone; {today} prints it.
const PRINTED_ON_KEY = "document.printed_on";
// The company's exchange rates in the record: a list of { currency, to_base } with the company currency as the base.

const ratesOf = (values) => ratesFrom(values[RATES_KEY], values[BASE_CURRENCY_KEY]);
// For convert() in formulas: amounts converted with the record's rates.
const converterFor = (values) => (amount, from, to) => convertAmount(amount, from, to, ratesOf(values));
function formatValue(raw, variable, format = "auto", values = {}, item, opts = {}) {
    // "If empty, print …" is for a missing value only; a zero set to print blank stays blank.
    if (isEmpty(raw))
        return opts.empty_text ?? "";
    const text = formatOne(raw, variable, format, values, item, opts);
    return opts.new_line_after && text ? `${text}\n` : text;
}
function formatOne(raw, variable, format, values, item, opts) {
    if (isEmpty(raw))
        return "";
    const asText = (x) => (x && typeof x === "object" ? Object.values(x).filter((v) => !isEmpty(v)).join(" ") : String(x));
    if (Array.isArray(raw))
        return applyCase(joinList(raw.map(asText), opts), opts.case);
    if (typeof raw === "object")
        return "";
    if (opts.as_text)
        return applyCase(String(raw), opts.case);
    const type = variable?.type;
    const effective = format !== "auto"
        ? format
        : type === "date"
            ? "date"
            : type === "datetime"
                ? "datetime"
                : type === "amount"
                    ? "amount"
                    : type === "number" || type === "percentage"
                        ? "number"
                        : "auto";
    let unit = variable?.unit_key ? lookup(values, variable.unit_key, item) : undefined;
    let rawValue = raw;
    // Weight and volume in another unit (kg / lb / mt, cbm / cft) when the value carries its unit; the target unit is
    // fixed or read from a field or print option.
    const unitTo = opts.unit_to ?? (opts.unit_to_key ? unitOf(lookup(values, opts.unit_to_key, item)) : undefined);
    if (unitTo && unit !== undefined) {
        const converted = convertUnit(Number(raw), unit, unitTo);
        if (converted && !Number.isNaN(Number(raw))) {
            rawValue = converted.value;
            unit = converted.unit;
        }
    }
    const withUnit = (s) => (unit ? `${s} ${unit}` : s);
    const numeric = typeof raw === "number" || (typeof raw === "string" && raw.trim() !== "" && !Number.isNaN(Number(raw)));
    if (numeric && Number(raw) === 0 && opts.zero && opts.zero !== "show")
        return zeroText(opts) ?? "";
    const dec = Number.isInteger(opts.decimals) ? Math.min(20, Math.max(0, opts.decimals)) : undefined;
    const out = (() => {
        switch (effective) {
            case "number":
            case "number_intl":
            case "number_plain": {
                const locale = effective === "number" ? "en-IN" : "en-US";
                const text = formatNumber(rawValue, dec ?? 0, dec ?? 3, locale, effective !== "number_plain");
                return withUnit(text) + (type === "percentage" ? "%" : "");
            }
            case "amount":
            case "amount_intl":
            case "amount_no_code":
            case "amount_intl_no_code": {
                const indian = effective === "amount" || effective === "amount_no_code";
                const showCode = effective === "amount" || effective === "amount_intl";
                let code = variable?.currency_key ? String(lookup(values, variable.currency_key, item) ?? "") : "";
                let n = Number(raw);
                let original = "";
                const target = opts.convert ? String(opts.convert.to_key ? lookup(values, opts.convert.to_key, item) ?? "" : opts.convert.to ?? "") : "";
                if (target && !Number.isNaN(n)) {
                    const from = code || String(values[BASE_CURRENCY_KEY] ?? "");
                    const converted = convertAmount(n, from, target, ratesOf(values));
                    // With no rate the amount prints unconverted, never a wrong number.
                    if (converted !== null && from !== target) {
                        if (opts.convert?.show_original)
                            original = ` (${from} ${formatNumber(roundMoney(n, dec ?? 2), dec ?? 2, dec ?? 2, indian ? "en-IN" : "en-US")})`;
                        n = converted;
                        code = target;
                    }
                }
                const text = formatNumber(Number.isNaN(n) ? raw : roundMoney(n, dec ?? 2), dec ?? 2, dec ?? 2, indian ? "en-IN" : "en-US");
                return `${showCode && code ? `${code} ` : ""}${text}${original}`;
            }
            case "words":
                return evaluateFormula("words(x)", { values: { x: raw }, listOf: () => undefined }).value;
            case "words_intl": {
                const code = variable?.currency_key ? String(lookup(values, variable.currency_key, item) ?? "") : "";
                return amountInWordsIntl(Number(raw), code);
            }
            case "upper":
            case "lower":
            case "title":
                return applyCase(String(raw), effective);
            default:
                if (DATE_STYLES.includes(effective))
                    return formatDate(raw, effective);
                if (type === "boolean")
                    return raw === true || ["true", "yes", "1"].includes(String(raw).toLowerCase()) ? "Yes" : "No";
                return String(raw);
        }
    })();
    return applyCase(out, opts.case);
}
function formatFormulaResult(value, grouping = "indian") {
    if (value === null || value === undefined)
        return "";
    if (typeof value === "number")
        return value.toLocaleString(groupingLocale(grouping), { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(value) ? 0 : 2 });
    if (typeof value === "boolean")
        return value ? "Yes" : "No";
    return String(value);
}
function splitTokens(text) {
    const parts = [];
    let last = 0;
    for (const m of text.matchAll(TOKEN)) {
        if (m.index > last)
            parts.push({ kind: "text", text: text.slice(last, m.index) });
        parts.push(m[1].startsWith("=") ? { kind: "formula", expr: m[1].slice(1) } : { kind: "token", key: m[1] });
        last = m.index + m[0].length;
    }
    if (last < text.length)
        parts.push({ kind: "text", text: text.slice(last) });
    return parts;
}
function evaluateCondition(cond, values, item, canRead = () => true) {
    if (!cond.key)
        return true;
    const v = canRead(cond.key) ? lookup(values, cond.key, item) : undefined;
    const s = isEmpty(v) ? "" : String(v);
    const target = cond.value ?? "";
    switch (cond.op) {
        case "is":
            return s.toLowerCase() === target.toLowerCase();
        case "is_not":
            return s.toLowerCase() !== target.toLowerCase();
        case "in":
            return target
                .split(",")
                .map((x) => x.trim().toLowerCase())
                .includes(s.toLowerCase());
        case "is_empty":
            return isEmpty(v);
        case "is_not_empty":
            return !isEmpty(v);
        // A missing or non-numeric value is neither more nor less than anything (an empty value is not 0).
        case "greater_than":
            return s.trim() !== "" && !Number.isNaN(Number(v)) && Number(v) > Number(target);
        case "less_than":
            return s.trim() !== "" && !Number.isNaN(Number(v)) && Number(v) < Number(target);
        case "is_true":
            return v === true || s === "true" || s.toLowerCase() === "yes";
        case "is_false":
            return !(v === true || s === "true" || s.toLowerCase() === "yes");
        default:
            return false;
    }
}
function evaluateGroup(group, values, item, canRead) {
    const rules = (group?.rules || []).filter((r) => r.key);
    if (!rules.length)
        return true;
    return group.match === "any" ? rules.some((r) => evaluateCondition(r, values, item, canRead)) : rules.every((r) => evaluateCondition(r, values, item, canRead));
}
const hasConditions = (group) => !!group?.rules?.some((r) => r.key);
function describeGroup(group, index) {
    const word = group.match === "any" ? " or " : " and ";
    return group.rules
        .filter((r) => r.key)
        .map((r) => {
        const op = CONDITION_OPS.find((o) => o.value === r.op);
        return `${index[r.key]?.label ?? r.key} ${op?.label ?? r.op}${op?.needsValue ? ` ${r.value ?? ""}` : ""}`;
    })
        .join(word);
}
// Every field a formula reads: the ones it names, and the exchange rates when it converts.
const formulaKeys = (expr) => [...formulaRefs(expr), ...(formulaFunctions(expr).includes("convert") ? [RATES_KEY, BASE_CURRENCY_KEY] : [])];
function keysIn(value, into) {
    if (typeof value === "string") {
        for (const m of value.matchAll(TOKEN)) {
            if (m[1].startsWith("=")) {
                formulaKeys(m[1].slice(1)).forEach((k) => into.add(k));
            }
            else
                into.add(m[1]);
        }
    }
    else if (Array.isArray(value)) {
        value.forEach((v) => keysIn(v, into));
    }
    else if (value && typeof value === "object") {
        // {today} in a page number block, also one inside a header, footer or column, prints the host's print date.
        const block = value;
        if (block.type === "PageNo" && String(block.props?.text ?? "").includes("{today}"))
            into.add(PRINTED_ON_KEY);
        Object.entries(value).forEach(([k, v]) => {
            // A merge's covered cells are not printed, so their text uses no variables.
            if (k === "covered_text")
                return;
            // Converting a currency reads the company's rates and base currency.
            if (k === "convert" && v && typeof v === "object")
                [RATES_KEY, BASE_CURRENCY_KEY].forEach((x) => into.add(x));
            if (["key", "value_key", "text_key", "repeat_list", "image_key", "logo_key", "sub_list", "stops_list", "sort_by", "group_by", "to_key", "unit_to_key", "carry_field"].includes(k) && typeof v === "string" && v)
                into.add(v);
            else
                keysIn(v, into);
        });
    }
}
function componentVariables(component) {
    const keys = new Set();
    keysIn(component, keys);
    return [...keys];
}
function variablesUsed(content) {
    const keys = new Set();
    const add = (c) => componentVariables(c).forEach((k) => keys.add(k));
    content.content.forEach(add);
    Object.values(content.zones || {}).forEach((zone) => zone.forEach(add));
    // Required fields are checked before printing even when no block prints them.
    const required = content.root?.props?.required_keys;
    if (Array.isArray(required))
        required.forEach((k) => typeof k === "string" && k && keys.add(k));
    return [...keys].filter((k) => !k.startsWith(OPTION_PREFIX)).sort();
}
function isNotApplicable(v, facts = {}) {
    if (v.status === "not_applicable")
        return true;
    return Object.entries(v.applies_to || {}).some(([fact, allowed]) => {
        const wanted = facts[fact];
        return !!wanted?.length && !!allowed.length && !wanted.some((w) => allowed.includes(w));
    });
}
// Splits the catalogue into what can apply to the template's filters and what cannot (a list that cannot apply
// takes its fields with it).
function splitApplicable(groups, facts = {}) {
    const hidden = [];
    const keys = [];
    const collect = (v) => {
        keys.push(v.key);
        (v.fields || []).forEach(collect);
    };
    const prune = (vars) => vars.flatMap((v) => {
        if (isNotApplicable(v, facts)) {
            collect(v);
            return [];
        }
        return [v.fields ? { ...v, fields: prune(v.fields) } : v];
    });
    const usable = groups.map((g) => {
        const variables = prune(g.variables);
        const out = g.variables.filter((v) => isNotApplicable(v, facts));
        if (out.length)
            hidden.push({ ...g, variables: out });
        return { ...g, variables };
    });
    return { usable: usable.filter((g) => g.variables.length), hidden, keys };
}
// A value prints with its currency or unit, and a field inside a list needs that list, so the record must
// return those keys too even when the design never prints them on their own.
function withDependencies(keys, index) {
    const all = new Set(keys);
    keys.forEach((k) => {
        const v = index[k];
        if (!v)
            return;
        if (v.currency_key)
            all.add(v.currency_key);
        if (v.unit_key)
            all.add(v.unit_key);
        if (v.listKey)
            all.add(v.listKey);
    });
    return [...all].filter((k) => !k.startsWith(OPTION_PREFIX)).sort();
}
function optionUsage(content, optionId) {
    const key = `${OPTION_PREFIX}${optionId}`;
    return content.content.filter((c) => componentVariables(c).some((k) => k === key || k.startsWith(`${key}.`))).map((c) => c.props.id);
}
// The values a document prints with: the record's values plus each print option (option.<id>), the chosen value or
// its default. A record picker also narrows its list to the items picked (by position in the list).
function applyPrintOptions(base, options, chosen) {
    const values = { ...base };
    Object.entries(chosen).forEach(([id, v]) => (values[`${OPTION_PREFIX}${id}`] = v));
    options.forEach((o) => (values[`${OPTION_PREFIX}${o.id}`] = chosen[o.id] ?? o.default));
    // Picks are positions in the whole list (the record's, or one typed in another option); several pickers on one list
    // keep the items each of them picked.
    const picks = {};
    options.forEach((o) => {
        var _a;
        const v = values[`${OPTION_PREFIX}${o.id}`];
        if (o.type === "record_picker" && o.source && Array.isArray(v) && v.length && Array.isArray(values[o.source]))
            (picks[_a = o.source] ?? (picks[_a] = [])).push(v);
    });
    Object.entries(picks).forEach(([source, sets]) => {
        values[source] = values[source].filter((_, i) => sets.every((set) => set.includes(i)));
    });
    return values;
}

;// ./src/template-builder/render.tsx




const CanvasContext = (0,external_react_namespaceObject.createContext)(null);
const EMPTY_PARTS = { headers: [], footers: [] };
const RenderContext = (0,external_react_namespaceObject.createContext)({
    mode: "names",
    values: {},
    index: {},
    invalid: [],
    parts: EMPTY_PARTS,
});
const useRenderState = () => (0,external_react_namespaceObject.useContext)(RenderContext);
const SIZE_EM = { S: 0.85, M: 1, L: 1.3, XL: 1.75 };
function fontSizeCss(size, sizePx) {
    if (sizePx && sizePx > 0)
        return `${sizePx}px`;
    return size ? `${SIZE_EM[size]}em` : undefined;
}
function styleCss(style = {}) {
    const css = {};
    const fontSize = fontSizeCss(style.size, style.size_px);
    if (fontSize)
        css.fontSize = fontSize;
    if (style.bold)
        css.fontWeight = 600;
    if (style.align)
        css.textAlign = style.align;
    if (style.color)
        css.color = style.color;
    if (style.fill)
        css.background = style.fill;
    if (style.padding_mm)
        css.padding = `${style.padding_mm}mm`;
    if (style.space_after_mm !== undefined)
        css.marginBottom = `${style.space_after_mm}mm`;
    if (style.border === "box")
        css.border = "0.6pt solid #333";
    if (style.border === "top")
        css.borderTop = "0.6pt solid #333";
    if (style.border === "bottom")
        css.borderBottom = "0.6pt solid #333";
    if (style.keep_together)
        css.breakInside = "avoid";
    return css;
}
// The one permission check. A caller that passes no user gets nothing restricted; only the builder's "All fields" view
// is unrestricted.
const holds = (state, permission) => !permission || state.mode === "names" || !!state.unrestricted || !!state.user?.permissions.includes(permission);
// A list's permission covers its count, the fields of its items and the lists inside them.
function canSee(state, key) {
    let at = key && !state.index[key] && key.endsWith(".count") ? key.slice(0, -".count".length) : key;
    for (const seen = new Set(); at && !seen.has(at); at = state.index[at]?.listKey) {
        if (!holds(state, state.index[at]?.permission))
            return false;
        seen.add(at);
    }
    return true;
}
// formatValue for a printed field: a unit, currency, conversion target or exchange rate the user cannot see is left out,
// and an amount whose conversion needs one prints unconverted.
function formatVisible(state, raw, key, format, values = state.values, item, options) {
    const hidden = (k) => !!k && !canSee(state, k);
    let variable = key ? state.index[key] : undefined;
    let opts = options;
    const noCurrency = hidden(variable?.currency_key);
    if (variable && (noCurrency || hidden(variable.unit_key)))
        variable = { ...variable, currency_key: noCurrency ? undefined : variable.currency_key, unit_key: hidden(variable.unit_key) ? undefined : variable.unit_key };
    if (opts?.convert && (noCurrency || [opts.convert.to_key, RATES_KEY, BASE_CURRENCY_KEY].some(hidden)))
        opts = { ...opts, convert: undefined };
    if (hidden(opts?.unit_to_key))
        opts = { ...opts, unit_to_key: undefined };
    return formatValue(raw, variable, format, values, item, opts);
}
const canSeeFormula = (state, expr) => formulaKeys(expr).every((k) => canSee(state, k));
const groupHolds = (state, group, item) => evaluateGroup(group, state.values, item, (k) => canSee(state, k));
const conditionHolds = (state, cond) => evaluateCondition(cond, state.values, undefined, (k) => canSee(state, k));
// Whether a block prints: its rule, its permission, and a field the user cannot see when it is set to hide. Its
// "otherwise" text is part of the block: a user without the permission sees neither.
function blockShows(state, rules, usedKeys) {
    const ruleOk = state.mode === "names" || groupHolds(state, rules?.show_when);
    const permissionOk = holds(state, rules?.permission);
    const hiddenField = rules?.if_cant_see === "hide" && usedKeys.some((k) => !canSee(state, k));
    return { ruleOk, visible: ruleOk && permissionOk && !hiddenField, otherwise: !ruleOk && permissionOk ? rules?.otherwise : undefined };
}
function Chip({ k }) {
    const { index, invalid } = useRenderState();
    const cls = `cms-chip${index[k] ? "" : " cms-chip--unknown"}${invalid.includes(k) ? " cms-chip--invalid" : ""}`;
    return ((0,jsx_runtime_namespaceObject.jsx)("span", { className: cls, title: variableLabel(index, k), children: index[k]?.label ?? k }));
}
function listOf(index) {
    return (key) => index[key]?.listKey;
}
function FormulaChip({ expr }) {
    const { index } = useRenderState();
    const pretty = fieldLabels(expr, (k) => index[k]?.label);
    return ((0,jsx_runtime_namespaceObject.jsxs)("span", { className: "cms-chip cms-chip--formula", title: `= ${expr}`, children: ["= ", pretty] }));
}
function TokenText({ text, item, format, options, mask = "mask", values: scope, }) {
    const state = useRenderState();
    const { mode, index } = state;
    const values = scope ?? state.values;
    return ((0,jsx_runtime_namespaceObject.jsx)(jsx_runtime_namespaceObject.Fragment, { children: splitTokens(text || "").map((part, i) => {
            if (part.kind === "text")
                return (0,jsx_runtime_namespaceObject.jsx)("span", { children: part.text }, i);
            if (part.kind === "formula") {
                if (mode === "names")
                    return (0,jsx_runtime_namespaceObject.jsx)(FormulaChip, { expr: part.expr }, i);
                if (!canSeeFormula(state, part.expr))
                    return (0,jsx_runtime_namespaceObject.jsx)("span", { children: mask === "blank" ? "" : "Ø" }, i);
                const { value, error } = evaluateFormula(part.expr, { values, item, listOf: listOf(index), convert: converterFor(values), grouping: state.grouping });
                if (error)
                    return (0,jsx_runtime_namespaceObject.jsx)("span", { children: "#ERR" }, i);
                // A total or difference of amounts prints as an amount (currency, two decimals) like the fields it adds up.
                const refs = formulaRefs(part.expr);
                const fns = formulaFunctions(part.expr);
                if (typeof value === "number" && refs.length && refs.every((k) => index[k]?.type === "amount") && !["count", "words", "days_between", "upper", "convert"].some((f) => fns.includes(f)))
                    return (0,jsx_runtime_namespaceObject.jsx)("span", { children: formatVisible(state, value, refs[0], format, values, item, options) }, i);
                // A number with its own format or options (decimals, how zero prints) uses them; otherwise the plain default.
                if (typeof value === "number" && ((format && format !== "auto") || (options && Object.keys(options).length)))
                    return (0,jsx_runtime_namespaceObject.jsx)("span", { children: formatVisible(state, value, undefined, format && format !== "auto" ? format : state.grouping === "international" ? "number_intl" : "number", values, item, options) }, i);
                return (0,jsx_runtime_namespaceObject.jsx)("span", { children: formatFormulaResult(value, state.grouping) }, i);
            }
            if (mode === "names")
                return (0,jsx_runtime_namespaceObject.jsx)(Chip, { k: part.key }, i);
            if (!canSee(state, part.key))
                return (0,jsx_runtime_namespaceObject.jsx)("span", { children: mask === "blank" ? "" : "Ø" }, i);
            const raw = lookup(values, part.key, item);
            if (isEmpty(raw) && state.required?.includes(part.key))
                return ((0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-missing", title: "Required: fill it on the record before printing", children: index[part.key]?.label ?? part.key }, i));
            return (0,jsx_runtime_namespaceObject.jsx)("span", { children: formatVisible(state, raw, part.key, format, values, item, options) }, i);
        }) }));
}
// Text with empty lines removed: a line whose fields are all empty does not print. A field the user cannot see counts
// as filled, so a missing line never tells that it is empty.
function linesWithValues(state, text, values = state.values, item) {
    return text
        .split("\n")
        .filter((line) => {
        const parts = splitTokens(line);
        const fields = parts.filter((p) => p.kind === "token");
        if (!fields.length)
            return true;
        return fields.some((p) => {
            const key = p.key;
            if (!canSee(state, key))
                return true;
            const v = lookup(values, key, item);
            return v !== undefined && v !== null && v !== "";
        });
    })
        .join("\n");
}
function Block({ rules, style, editing, usedKeys = [], children, className = "", as = "div", }) {
    const state = useRenderState();
    const { index, invalid } = state;
    const conditional = hasConditions(rules?.show_when);
    const { ruleOk, visible, otherwise } = blockShows(state, rules, usedKeys);
    const usesInvalid = usedKeys.some((k) => invalid.includes(k));
    const printOn = rules?.print_on && rules.print_on !== "once" ? PRINT_ON.find((p) => p.value === rules.print_on)?.label : null;
    if (!visible && !editing) {
        if (otherwise)
            return (0,jsx_runtime_namespaceObject.jsx)("div", { className: `cms-block ${className}`, children: otherwise });
        return null;
    }
    const cls = ["cms-block", className, !visible ? "cms-block--hidden" : "", usesInvalid ? "cms-block--invalid" : ""].filter(Boolean).join(" ");
    const Tag = as;
    return ((0,jsx_runtime_namespaceObject.jsxs)(Tag, { className: cls, style: styleCss(style), children: [editing && (conditional || printOn || rules?.permission) && ((0,jsx_runtime_namespaceObject.jsxs)("span", { className: "cms-block__rules", children: [conditional && ((0,jsx_runtime_namespaceObject.jsxs)("span", { className: "cms-block__rule", children: [ruleOk ? "Only when " : "Hidden: ", describeGroup(rules.show_when, index)] })), printOn && ((0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-block__rule cms-block__rule--page", "data-on": rules?.print_on, children: printOn })), rules?.permission && (0,jsx_runtime_namespaceObject.jsxs)("span", { className: "cms-block__rule cms-block__rule--perm", children: ["Needs ", rules.permission] })] })), !ruleOk && editing && rules?.otherwise ? (0,jsx_runtime_namespaceObject.jsxs)("span", { className: "cms-block__otherwise", children: ["Otherwise: ", rules.otherwise] }) : null, children] }));
}

;// ./src/template-builder/canvasTools.tsx

// Canvas-only tools (no effect on print): drag column borders, and the right-click menu of a table cell.
// They only render while editing on the canvas (CanvasContext is set); server and preview never see them.





// Handles on the borders between columns. edges: the column borders in px from the left of the box (first = 0,
// last = full width), read after each render; onCommit gets the new widths in px when the drag ends.
function ColumnResizer({ box, edges, onCommit }) {
    const canvas = (0,external_react_namespaceObject.useContext)(CanvasContext);
    const [pos, setPos] = (0,external_react_namespaceObject.useState)(null);
    const [drag, setDrag] = (0,external_react_namespaceObject.useState)(null);
    const refresh = () => {
        const next = edges();
        setPos((old) => (JSON.stringify(next) === JSON.stringify(old) ? old : next));
    };
    (0,external_react_namespaceObject.useLayoutEffect)(refresh);
    (0,external_react_namespaceObject.useEffect)(() => {
        const el = box.current;
        if (!el || typeof ResizeObserver === "undefined")
            return;
        let frame = 0;
        // Updating state inside the observer's callback resizes in the same frame and makes the browser report a
        // "ResizeObserver loop" error; the next frame is soon enough.
        const observer = new ResizeObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(refresh);
        });
        observer.observe(el);
        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
        };
    }, [box.current]);
    const layer = (0,external_react_namespaceObject.useRef)(null);
    // Puck's canvas stops pointerdown before it reaches the handle, and would start dragging the whole block, so the
    // press is taken at the window's capture phase, ahead of everything else.
    (0,external_react_namespaceObject.useEffect)(() => {
        const win = layer.current?.ownerDocument.defaultView;
        if (!win || !canvas)
            return;
        const down = (e) => {
            const handle = e.target?.closest?.("[data-resize-index]");
            if (!handle || e.button !== 0 || handle.parentElement !== layer.current)
                return;
            e.preventDefault();
            e.stopPropagation();
            setDrag({ index: Number(handle.dataset.resizeIndex), startX: e.clientX, delta: 0 });
        };
        win.addEventListener("pointerdown", down, true);
        return () => win.removeEventListener("pointerdown", down, true);
    }, [canvas, !!pos]);
    const latest = (0,external_react_namespaceObject.useRef)({ drag, pos, onCommit });
    latest.current = { drag, pos, onCommit };
    (0,external_react_namespaceObject.useEffect)(() => {
        if (!drag)
            return;
        const doc = box.current?.ownerDocument ?? document;
        const move = (e) => setDrag((d) => (d ? { ...d, delta: e.clientX - d.startX } : d));
        const up = (e) => {
            const { drag: d, pos: edgesNow, onCommit: commit } = latest.current;
            setDrag(null);
            const delta = d ? e.clientX - d.startX : 0;
            if (d && edgesNow && Math.abs(delta) > 1) {
                const widths = edgesNow.slice(1).map((x, i) => x - edgesNow[i]);
                commit(resizeWidths(widths, d.index, delta));
            }
        };
        doc.addEventListener("pointermove", move);
        doc.addEventListener("pointerup", up);
        return () => {
            doc.removeEventListener("pointermove", move);
            doc.removeEventListener("pointerup", up);
        };
    }, [!!drag]);
    if (!canvas || !pos || pos.length < 3)
        return null;
    return ((0,jsx_runtime_namespaceObject.jsx)("div", { ref: layer, className: "cms-colresize", "aria-hidden": "true", children: pos.slice(1, -1).map((x, i) => {
            const index = i + 1;
            const shift = drag?.index === index ? drag.delta : 0;
            return (0,jsx_runtime_namespaceObject.jsx)(Handle, { index: index, left: x + shift - 3, active: drag?.index === index }, index);
        }) }));
}
// One border handle, marked so the press can be caught before Puck sees it (see ColumnResizer).
function Handle({ left, index, active }) {
    return (0,jsx_runtime_namespaceObject.jsx)("span", { "data-resize-index": index, className: `cms-colresize__handle${active ? " is-dragging" : ""}`, style: { left: `${left}px` }, title: "Drag to change the column widths" });
}
// Borders of a row of columns (or <col> elements), in px from the left of `box`.
function edgesOf(box, cells) {
    if (!box || !cells.length)
        return null;
    const left = box.getBoundingClientRect().left;
    const edges = [Math.round(cells[0].getBoundingClientRect().left - left), ...cells.map((c) => Math.round(c.getBoundingClientRect().right - left))];
    return edges.every((e, i) => i === 0 || e > edges[i - 1]) ? edges : null;
}
// The right-click menu of a table cell: insert or delete rows and columns, span, bold, alignment.
function CellMenu({ tableId, menu, doc, onClose }) {
    const canvas = (0,external_react_namespaceObject.useContext)(CanvasContext);
    const ref = (0,external_react_namespaceObject.useRef)(null);
    (0,external_react_namespaceObject.useEffect)(() => (canvas && ref.current ? canvas.attachHandle(ref.current) : undefined), [canvas]);
    (0,external_react_namespaceObject.useEffect)(() => {
        const away = (e) => !ref.current?.contains(e.target) && onClose();
        const esc = (e) => e.key === "Escape" && onClose();
        doc.addEventListener("pointerdown", away, true);
        doc.addEventListener("keydown", esc);
        return () => {
            doc.removeEventListener("pointerdown", away, true);
            doc.removeEventListener("keydown", esc);
        };
    }, [doc, onClose]);
    if (!canvas)
        return null;
    const run = (e) => {
        canvas.editTable(tableId, e);
        onClose();
    };
    const { r, c } = menu;
    const items = [
        { label: "Insert row above", edit: { kind: "addRow", at: r } },
        { label: "Insert row below", edit: { kind: "addRow", at: r + 1 } },
        { label: "Insert column left", edit: { kind: "addCol", at: c } },
        { label: "Insert column right", edit: { kind: "addCol", at: c + menu.span } },
        { label: "Delete row", edit: { kind: "removeRow", at: r }, disabled: menu.rows <= 1 },
        { label: "Delete column", edit: { kind: "removeCol", at: c }, disabled: menu.columns <= 1 },
        { label: "Span one more column", edit: { kind: "span", r, c, n: menu.span + 1 }, disabled: c + menu.span >= menu.columns },
        { label: "Back to one column", edit: { kind: "span", r, c, n: 1 }, disabled: menu.span <= 1 },
        { label: "Bold", edit: { kind: "bold", r, c } },
        { label: "Align left / centre / right", edit: { kind: "align", r, c } },
    ];
    return (0,external_react_dom_namespaceObject.createPortal)((0,jsx_runtime_namespaceObject.jsx)("div", { ref: ref, className: "cms-cellmenu", role: "menu", style: { left: menu.x, top: menu.y }, onContextMenu: (e) => e.preventDefault(), children: items.map((it) => ((0,jsx_runtime_namespaceObject.jsx)("button", { type: "button", role: "menuitem", disabled: it.disabled, onClick: () => run(it.edit), children: it.label }, it.label))) }), doc.body);
}
// A right-click menu of plain actions (a row of columns uses it), styled as the table cell menu.
function ActionMenu({ at, doc, items, onClose }) {
    const canvas = (0,external_react_namespaceObject.useContext)(CanvasContext);
    const ref = (0,external_react_namespaceObject.useRef)(null);
    // Opens left of / above the pointer when it would run past the edge of the page view.
    const [pos, setPos] = (0,external_react_namespaceObject.useState)(at);
    (0,external_react_namespaceObject.useLayoutEffect)(() => {
        const el = ref.current;
        const view = doc.defaultView;
        if (!el || !view)
            return;
        const { width, height } = el.getBoundingClientRect();
        setPos({ x: at.x + width > view.innerWidth ? Math.max(0, at.x - width) : at.x, y: at.y + height > view.innerHeight ? Math.max(0, at.y - height) : at.y });
    }, [at.x, at.y, doc]);
    (0,external_react_namespaceObject.useEffect)(() => (canvas && ref.current ? canvas.attachHandle(ref.current) : undefined), [canvas]);
    (0,external_react_namespaceObject.useEffect)(() => {
        const away = (e) => !ref.current?.contains(e.target) && onClose();
        const esc = (e) => e.key === "Escape" && onClose();
        doc.addEventListener("pointerdown", away, true);
        doc.addEventListener("keydown", esc);
        return () => {
            doc.removeEventListener("pointerdown", away, true);
            doc.removeEventListener("keydown", esc);
        };
    }, [doc, onClose]);
    if (!canvas)
        return null;
    return (0,external_react_dom_namespaceObject.createPortal)((0,jsx_runtime_namespaceObject.jsx)("div", { ref: ref, className: "cms-cellmenu", role: "menu", style: { left: pos.x, top: pos.y }, onContextMenu: (e) => e.preventDefault(), children: items.map((it) => ((0,jsx_runtime_namespaceObject.jsx)("button", { type: "button", role: "menuitem", disabled: it.disabled, onClick: () => {
                onClose();
                it.run();
            }, children: it.label }, it.label))) }), doc.body);
}
// Row numbers and column letters around a table on the canvas, as in the panel's cell grid (so "row 3, column B"
// means the same in both). Read from the rendered cells after each render; nothing here prints.
// cells: which cells to read (a row of columns reads only its own, not those of a table inside a column); rows: false
// leaves out the row numbers (a row of columns has one row).
function GridLabels({ box, table, cells = "[data-cell]", rows = true }) {
    const [labels, setLabels] = (0,external_react_namespaceObject.useState)([]);
    (0,external_react_namespaceObject.useLayoutEffect)(() => {
        const el = box.current;
        const t = table.current;
        if (!el || !t)
            return;
        const origin = el.getBoundingClientRect();
        const out = [];
        // Letters sit on the top border, so they cover as little as possible of a title just above the table.
        const top = t.getBoundingClientRect().top - origin.top;
        const seenCols = new Set();
        const seenRows = new Set();
        t.querySelectorAll(cells).forEach((cell) => {
            const [r, c] = (cell.dataset.cell || "").split(":").map(Number);
            const rect = cell.getBoundingClientRect();
            if (rows && !seenRows.has(r)) {
                seenRows.add(r);
                out.push({ text: String(r + 1), x: rect.left - origin.left - 9, y: rect.top - origin.top + Math.min(rect.height / 2, 9) });
            }
            // A spanning cell would put its letter between two columns; only single cells name a column.
            if (!seenCols.has(c) && cell.colSpan === 1) {
                seenCols.add(c);
                out.push({ text: letterAt(c), x: rect.left - origin.left + rect.width / 2, y: top });
            }
        });
        setLabels((old) => (JSON.stringify(old) === JSON.stringify(out) ? old : out));
    });
    if (!labels.length)
        return null;
    return ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-gridlabels", "aria-hidden": "true", children: labels.map((l) => ((0,jsx_runtime_namespaceObject.jsx)("span", { style: { left: l.x, top: l.y }, children: l.text }, `${l.text}-${Math.round(l.x)}-${Math.round(l.y)}`))) }));
}

;// ./src/template-builder/selectors.ts
// A value to put inside a quoted attribute selector, e.g. `[data-m="${cssString(id)}"]`: block ids come from saved designs.
const cssString = (s) => typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(s) : s.replace(/[\\"]/g, "\\$&").replace(/[\u0000-\u001f\u007f]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `);

;// ./src/template-builder/canvasPages.ts
// Page view for the editing canvas: the canvas is one long editable column (Puck has a single drop zone), so instead of
// splitting it, this lays it out as A4 (or A3, Letter, Legal) sheets. It measures the canvas's own blocks, decides where
// each page ends with the same rules as the preview (header and footer space on every page, Page break, long tables
// split between rows, "keep on one page"), then pushes the first block or table row of each page down to the top of
// its sheet. Sheets and the gaps between them are drawn by the page element's background.
//
// The canvas also shows editing labels ("Only when …", "↻ For each …", markers for stamps), so it can run a little
// longer than the printout; the Preview, which measures without them, has the exact pages.
//
// Everything runs in the browser after the canvas has rendered; importing this module touches no DOM.


const SHEET_GAP_MM = 8;
const PX_PER_MM = 96 / 25.4;
const STYLE_ID = "cms-canvas-pages";
// Puck marks its canvas entry element while a block or palette item is being dragged.
const DRAGGING = "[data-puck-dragging]";
function styleFor(doc) {
    let el = doc.getElementById(STYLE_ID);
    if (!el) {
        el = doc.createElement("style");
        el.id = STYLE_ID;
        doc.head.appendChild(el);
    }
    return el;
}
// The blocks of the page in order: Puck's wrappers in the root drop zone (not the ones inside bands or columns).
function rootBlocks(body) {
    const all = Array.from(body.querySelectorAll("[data-puck-component]"));
    return all.filter((el) => !el.parentElement?.closest("[data-puck-component]"));
}
// Lays the canvas out as sheets and writes the spacing as CSS in the canvas document. Returns the number of sheets and
// the space kept for the header and footer on each sheet (drawn as labelled boxes by the page).
function layoutCanvasPages(input) {
    const { page, body, sheetHeightMm, marginMm, types, keepTogether } = input;
    const doc = page.ownerDocument;
    const style = styleFor(doc);
    const previous = style.textContent || "";
    // Measure the natural layout first.
    style.textContent = "";
    const sheet = sheetHeightMm * PX_PER_MM;
    const gap = SHEET_GAP_MM * PX_PER_MM;
    const margin = marginMm * PX_PER_MM;
    const usable = sheet - margin * 2;
    const minLeft = (input.minLeftMm || 0) * PX_PER_MM;
    const blocks = rootBlocks(body);
    const pageTop = page.getBoundingClientRect().top;
    const top = (el) => el.getBoundingClientRect().top - pageTop;
    const bodyBottom = body.getBoundingClientRect().bottom - pageTop;
    const isBand = (el) => ["Header", "Footer"].includes(types[el.dataset.puckComponent || ""]);
    // Each block's height includes the gap after it (up to the next block).
    const heights = blocks.map((el, i) => (i + 1 < blocks.length ? top(blocks[i + 1]) : bodyBottom) - top(el));
    // Band height on one of the user's pages: only the headers / footers that print on it, less the blocks inside them
    // that do not (e.g. a letterhead limited to page 1).
    const onPageOf = (id, design) => onDesignPage({ pages: input.bandPages?.[id || ""] }, design);
    const bandH = (kind, design) => blocks.reduce((s, el, i) => {
        const id = el.dataset.puckComponent || "";
        if (types[id] !== kind || !onPageOf(id, design))
            return s;
        const hidden = Array.from(el.querySelectorAll("[data-puck-component]")).filter((item) => !onPageOf(item.dataset.puckComponent, design));
        const outer = hidden.filter((item) => !hidden.some((o) => o !== item && o.contains(item)));
        return s + Math.max(0, heights[i] - outer.reduce((t, item) => t + item.getBoundingClientRect().height, 0));
    }, 0);
    const boundaries = [];
    let pageNo = 0;
    let design = 1;
    // The design page (Add page) each sheet belongs to; a long page runs onto more sheets of the same one.
    const sheetDesign = [1];
    // Page 1's header is part of the flow; later pages keep its space free at the top (the header prints there).
    const capacity = () => usable - bandH("Footer", design) - (pageNo ? bandH("Header", design) : 0);
    let left = capacity();
    // The room the sheet started with, so a header above the first block does not count as a block placed on it.
    let room = left;
    // The first block after a Page break starts its sheet even though the break's marker sits above it, so a block
    // taller than a page stays on its own page's sheet instead of leaving that sheet empty.
    let afterBreak = false;
    let opensSheet = false;
    const fresh = () => opensSheet || left >= room - 1;
    const newPage = (selector, kind) => {
        pageNo += 1;
        sheetDesign[pageNo] = design;
        boundaries.push({ page: pageNo, selector, kind });
        left = capacity();
        room = left;
        opensSheet = false;
    };
    // Sheets where a Footer block sits in the flow: the block itself shows there, so no "Footer prints here" box.
    const footerSheets = new Set();
    blocks.forEach((el, i) => {
        const id = el.dataset.puckComponent || "";
        const type = types[id];
        if (isBand(el)) {
            if (type === "Footer")
                footerSheets.add(pageNo);
            // Page 1's header sits in the flow, so it takes its room on the first sheet (capacity() leaves it out there).
            if (type === "Header" && pageNo === 0) {
                left -= heights[i];
                room -= heights[i];
            }
            return;
        }
        const h = heights[i];
        const sel = `[data-puck-component="${cssString(id)}"]`;
        if (type === "PageBreak") {
            // The break opens the next sheet and stays at its top, so the page it starts (Add page) is there to drop
            // blocks onto even while it is empty; everything after it follows on that sheet.
            design += 1;
            newPage(sel, "block");
            left -= h;
            afterBreak = true;
            return;
        }
        opensSheet = afterBreak;
        afterBreak = false;
        if (!fresh() && minLeft && left < minLeft)
            newPage(sel, "block");
        if (h <= left) {
            left -= h;
            return;
        }
        const rows = type === "Table" && !keepTogether.has(id) ? Array.from(el.querySelectorAll("tbody > tr[data-row]")) : [];
        if (!rows.length) {
            // A block that does not fit moves whole to the next sheet (unless it already starts one).
            if (!fresh())
                newPage(sel, "block");
            left -= h;
            return;
        }
        // A long table splits between rows: the rows that fit stay, the next row starts the next sheet.
        const end = top(el) + h;
        const rowH = rows.map((row, r) => (r + 1 < rows.length ? top(rows[r + 1]) : end) - top(row));
        const before = top(rows[0]) - top(el);
        if (before + rowH[0] > left && !fresh())
            newPage(sel, "block");
        left -= before;
        // As in the preview, a group heading (or a row kept with the next) never ends a sheet: it moves down too.
        const keep = (row) => row.classList.contains("cms-table__group") || row.dataset.keep === "1";
        rows.forEach((_, r) => {
            if (rowH[r] > left && r > 0) {
                let b = r;
                while (b - 1 > 0 && keep(rows[b - 1]))
                    b--;
                newPage(`${sel} tr[data-row="${rows[b].dataset.row}"]`, "row");
                for (let k = b; k < r; k++)
                    left -= rowH[k];
            }
            left -= rowH[r];
        });
    });
    // Push each page's first block or row to the top of its sheet, one at a time (each push moves what follows).
    let css = "";
    // While something is dragged, the pushed space is padding instead of margin: the rest of a sheet then belongs to its
    // last block and the top of the next sheet to its first one. Puck only places a drop next to a block the dragged
    // item overlaps; over a bare margin it falls back to the end of the zone, i.e. the last page.
    let dragCss = "";
    const reserve = (n) => (n > 0 ? bandH("Header", sheetDesign[n] ?? design) : 0);
    for (const b of boundaries) {
        style.textContent = css;
        const el = doc.querySelector(b.selector);
        if (!el)
            continue;
        const want = b.page * (sheet + gap) + margin + reserve(b.page);
        const space = Math.max(0, Math.round(want - top(el)));
        if (b.kind === "row") {
            css += `${b.selector}>td,${b.selector}>th{border-top:${space}px solid transparent !important}\n`;
            continue;
        }
        css += `${b.selector}{margin-top:${space}px !important}\n`;
        let prev = el.previousElementSibling;
        while (prev && !prev.dataset.puckComponent)
            prev = prev.previousElementSibling;
        const sheetEnd = (b.page - 1) * (sheet + gap) + sheet;
        // The empty rest of a sheet below a Page break's marker belongs to the page that break starts, so it goes to the
        // next block (a drop in its upper part lands before it, i.e. on that page) rather than to the break, where a drop
        // in the upper half would land before the break, on the previous page.
        const prevIsBreak = !!prev && types[prev.dataset.puckComponent || ""] === "PageBreak";
        const tail = prev && !prevIsBreak ? Math.max(0, Math.min(space, Math.round(sheetEnd - (prev.getBoundingClientRect().bottom - pageTop)))) : 0;
        if (prev && tail)
            dragCss += `${DRAGGING} [data-puck-component="${cssString(prev.dataset.puckComponent || "")}"]{padding-bottom:${tail}px !important}\n`;
        dragCss += `${DRAGGING} ${b.selector}{margin-top:0 !important;padding-top:${space - tail}px !important}\n`;
    }
    css += dragCss;
    const sheets = pageNo + 1;
    const total = sheets * sheet + (sheets - 1) * gap;
    css += `.cms-page--sheets{min-height:${total}px !important}\n`;
    // Puck's root drop zone ends after the last block; stretch it to the bottom of the last sheet so a drop anywhere on
    // an empty page (or below the last block) lands at the end instead of missing the zone.
    const zone = body.firstElementChild;
    if (zone?.dataset.puckDropzone)
        css += `.cms-page__body>[data-puck-dropzone]{min-height:${Math.max(0, Math.round(total - margin - top(zone)))}px !important}\n`;
    // Leave the CSS as it was when nothing moved, so watching the size cannot loop.
    style.textContent = css === previous ? previous : css;
    const bands = Array.from({ length: sheets }, (_, n) => ({
        headerMm: bandH("Header", sheetDesign[n] ?? design) / PX_PER_MM,
        footerMm: footerSheets.has(n) ? 0 : bandH("Footer", sheetDesign[n] ?? design) / PX_PER_MM,
    }));
    return { sheets, bands, sheetPages: Array.from({ length: sheets }, (_, n) => sheetDesign[n] ?? design) };
}

;// ./src/template-builder/paper.ts
const PAPER_MM = { A4: [210, 297], A3: [297, 420], Letter: [216, 279], Legal: [216, 356] };
function pageSize(root) {
    const known = typeof root.paper === "string" && Object.prototype.hasOwnProperty.call(PAPER_MM, root.paper);
    const [w, h] = known ? PAPER_MM[root.paper] : PAPER_MM.A4;
    return root.orientation === "landscape" ? { width: h, height: w } : { width: w, height: h };
}

;// ./src/template-builder/assets.ts
// Images a tenant uploads for its templates (logos, stamps). The design stores only the asset id; the host stores the file.
// An image address typed in a design or read from a record: only http(s) and data images load, anything else prints nothing.
const SAFE_SRC = /^(https?:\/\/|data:image\/)/i;
const safeSrc = (s) => (typeof s === "string" && SAFE_SRC.test(s.trim()) ? s.trim() : "");
// id → picture link for rendering; a link that is not http(s) or a data: image is left out.
const assetMap = (assets) => Object.fromEntries((assets ?? []).map((a) => [String(a?.id), safeSrc(a?.url)]).filter(([, url]) => url));
const IMAGE_TYPES = (/* unused pure expression or super */ null && (["image/png", "image/jpeg", "image/svg+xml"]));
const MAX_IMAGE_BYTES = (/* unused pure expression or super */ null && (2 * 1024 * 1024));
// An error to show, or null when the file can be uploaded.
function checkImageFile(file, maxBytes = MAX_IMAGE_BYTES) {
    if (!IMAGE_TYPES.includes(file.type))
        return "Use a PNG, JPG or SVG image.";
    if (file.size > maxBytes)
        return `The image is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit is ${(maxBytes / 1024 / 1024).toFixed(0)} MB.`;
    return null;
}
// Every uploaded image a design uses, at any depth (bands, columns), each once.
function assetsUsed(design) {
    const ids = new Set();
    const walk = (n) => {
        if (Array.isArray(n))
            n.forEach(walk);
        else if (n && typeof n === "object") {
            Object.entries(n).forEach(([k, v]) => {
                if ((k === "asset_id" || k === "logo_asset_id") && typeof v === "string" && v)
                    ids.add(v);
                else
                    walk(v);
            });
        }
    };
    walk(design);
    return [...ids].sort();
}

;// ./src/template-builder/safe.ts
// A design is JSON a user can edit, and many of its props end up in inline CSS. React writes a style value as it is,
// so a colour such as "red;background:url(http://…)" would add a declaration that makes the browser fetch a URL. Every
// design is cleaned here before it renders: colours must look like colours, sizes must be numbers, and the few words
// that reach CSS must be ones the builder offers. Anything else is dropped, and the block falls back to its default.
const SAFE_COLOR = /^(#[0-9a-f]{3,8}|[a-z]{3,30}|(?:rgb|hsl)a?\([\d\s.,%/]+\))$/i;
const safeColor = (v) => {
    if (typeof v !== "string")
        return undefined;
    const s = v.trim();
    return SAFE_COLOR.test(s) ? s : undefined;
};
const NUMBER_KEY = /(_mm|_pt|_pct|_px)$|^(rotate|opacity)$/;
const COLOR_KEY = /^(color|fill|accent)$|_(color|fill)$/;
const WORDS = {
    align: ["left", "center", "right", "justify"],
    valign: ["top", "middle", "bottom"],
    fit: ["contain", "cover", "fill"],
    line: ["solid", "dashed", "dotted", "double"],
    side: ["left", "right"],
    position: ["top", "middle", "bottom"],
};
// These keys only ever hold a number, a colour or one word. React writes an array as its items joined, so
// fill: ["url(…)"] would reach CSS as url(…): anything but the plain value is dropped.
function cleanValue(key, value) {
    if (value === null || value === undefined || value === "")
        return { keep: true, value };
    if (NUMBER_KEY.test(key)) {
        const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
        return Number.isFinite(n) ? { keep: true, value: n } : { keep: false };
    }
    if (COLOR_KEY.test(key)) {
        const c = safeColor(value);
        return c ? { keep: true, value: c } : { keep: false };
    }
    if (Object.prototype.hasOwnProperty.call(WORDS, key)) {
        return typeof value === "string" && WORDS[key].includes(value) ? { keep: true, value } : { keep: false };
    }
    return { keep: true, value: cleanDesign(value) };
}
// A copy of any part of a design (content, root props, page parts) with unsafe style values removed.
function cleanDesign(node) {
    if (Array.isArray(node))
        return node.map((v) => cleanDesign(v));
    if (!node || typeof node !== "object")
        return node;
    const out = {};
    for (const [key, value] of Object.entries(node)) {
        const cleaned = cleanValue(key, value);
        if (cleaned.keep)
            out[key] = cleaned.value;
    }
    return out;
}

;// ./src/template-builder/rich.ts
// Formatting inside a Text block, kept as a small markup in the block's text so fields, "hide empty lines" and old
// templates keep working: **bold**, *italic*, __underline__, and at the start of a line "[center] ", "[right] ",
// "[justify] ", then "- " (bullet) or "1. " (numbered). A backslash keeps the next marker as typed. {fields} and
// {=formulas} are never split. Only blocks with `rich: true` read the markup; HTML is never parsed.
const MARKERS = [
    ["**", "b"],
    ["__", "u"],
    ["*", "i"],
];
const ESCAPABLE = "*_\\[-•0123456789";
function markerAt(line, i) {
    for (const [m, mark] of MARKERS)
        if (line.startsWith(m, i))
            return [m, mark];
    return null;
}
// Where marker m next appears in the line from `from`, skipping fields and escapes; -1 when it doesn't.
function findMarker(line, m, from) {
    for (let j = from; j < line.length;) {
        if (line[j] === "\\") {
            j += 2;
            continue;
        }
        if (line[j] === "{") {
            const end = line.indexOf("}", j);
            if (end > 0) {
                j = end + 1;
                continue;
            }
        }
        const at = markerAt(line, j);
        if (at) {
            if (at[0] === m)
                return j;
            j += at[0].length;
            continue;
        }
        j++;
    }
    return -1;
}
function parseInline(line) {
    const out = [];
    const open = new Set();
    let buf = "";
    const push = () => {
        if (buf)
            out.push({ text: buf, marks: [...open] });
        buf = "";
    };
    for (let i = 0; i < line.length;) {
        const ch = line[i];
        if (ch === "\\" && i + 1 < line.length && ESCAPABLE.includes(line[i + 1])) {
            buf += line[i + 1];
            i += 2;
            continue;
        }
        if (ch === "{") {
            const end = line.indexOf("}", i);
            if (end > 0) {
                // Earlier versions escaped inside tokens ({party.contact\_name}). Quoted text in a formula keeps its backslashes.
                buf += line.slice(i, end + 1).replace(/"[^"]*"|'[^']*'|\\([*_\\])/g, (m, c) => c ?? m);
                i = end + 1;
                continue;
            }
        }
        const at = markerAt(line, i);
        if (at) {
            const [m, mark] = at;
            if (open.has(mark)) {
                push();
                open.delete(mark);
                i += m.length;
                continue;
            }
            // A marker opens only when a matching one closes it later in the line, so "5 * 3" stays as typed.
            if (findMarker(line, m, i + m.length) >= 0) {
                push();
                open.add(mark);
                i += m.length;
                continue;
            }
        }
        buf += ch;
        i++;
    }
    push();
    return out;
}
const ALIGN_RE = /^\[(center|right|justify|left)\] /;
const BULLET_RE = /^(- |• )/;
const NUMBER_RE = /^(\d+)\. /;
function lineParts(line) {
    let rest = line;
    let align;
    const a = rest.match(ALIGN_RE);
    if (a) {
        align = a[1];
        rest = rest.slice(a[0].length);
    }
    const b = rest.match(BULLET_RE);
    if (b)
        return { align, list: "ul", body: rest.slice(b[0].length) };
    const n = rest.match(NUMBER_RE);
    if (n)
        return { align, list: "ol", number: Number(n[1]), body: rest.slice(n[0].length) };
    return { align, body: rest };
}
function parseRich(text) {
    const blocks = [];
    (text || "").split("\n").forEach((line) => {
        const { align, list, number, body } = lineParts(line);
        const rich = { ...(align && align !== "left" ? { align } : {}), inlines: parseInline(body) };
        if (!list)
            return blocks.push({ kind: "p", ...rich });
        const last = blocks[blocks.length - 1];
        if (last && last.kind === list)
            last.items.push(rich);
        else
            blocks.push(list === "ol" ? { kind: "ol", start: number ?? 1, items: [rich] } : { kind: "ul", items: [rich] });
    });
    return blocks;
}
const MARK_TEXT = (/* unused pure expression or super */ null && ({ b: "**", i: "*", u: "__" }));
// Wraps the selection in the marker, or unwraps it when it is already wrapped; an empty selection gets **|**.
function toggleMark(text, start, end, mark) {
    const m = MARK_TEXT[mark];
    if (text.slice(start - m.length, start) === m && text.slice(end, end + m.length) === m && start !== end)
        return { text: text.slice(0, start - m.length) + text.slice(start, end) + text.slice(end + m.length), start: start - m.length, end: end - m.length };
    const sel = text.slice(start, end);
    if (sel.startsWith(m) && sel.endsWith(m) && sel.length >= 2 * m.length)
        return { text: text.slice(0, start) + sel.slice(m.length, sel.length - m.length) + text.slice(end), start, end: end - 2 * m.length };
    return { text: text.slice(0, start) + m + sel + m + text.slice(end), start: start + m.length, end: end + m.length };
}
// The lines the selection touches.
function touched(text, start, end) {
    const from = text.lastIndexOf("\n", start - 1) + 1;
    const nl = text.indexOf("\n", Math.max(end - (end > start && text[end - 1] === "\n" ? 1 : 0), start));
    const to = nl < 0 ? text.length : nl;
    return { from, to, lines: text.slice(from, to).split("\n") };
}
function rebuild(text, from, to, lines) {
    const body = lines.join("\n");
    return { text: text.slice(0, from) + body + text.slice(to), start: from, end: from + body.length };
}
// Bullets or numbers on the touched lines; pressing it again on a list that already has them removes them.
function setList(text, start, end, kind) {
    const { from, to, lines } = touched(text, start, end);
    const parts = lines.map(lineParts);
    const already = parts.every((p) => p.list === (kind === "bullet" ? "ul" : "ol"));
    let n = 0;
    const next = parts.map((p) => {
        const align = p.align && p.align !== "left" ? `[${p.align}] ` : "";
        if (already)
            return align + p.body;
        n += 1;
        return align + (kind === "bullet" ? "- " : `${n}. `) + p.body;
    });
    return rebuild(text, from, to, next);
}
function setAlign(text, start, end, align) {
    const { from, to, lines } = touched(text, start, end);
    const next = lines.map((line) => {
        const rest = line.replace(ALIGN_RE, "");
        return align === "left" ? rest : `[${align}] ${rest}`;
    });
    return rebuild(text, from, to, next);
}
// The formatting of the line the caret is on, for the toolbar's pressed buttons.
function lineFormat(text, caret) {
    const from = text.lastIndexOf("\n", caret - 1) + 1;
    const to = text.indexOf("\n", caret);
    const p = lineParts(text.slice(from, to < 0 ? text.length : to));
    return { list: p.list === "ul" ? "bullet" : p.list === "ol" ? "number" : undefined, align: p.align ?? "left" };
}
// The text without the markup (lists become "• " / "1. "), for turning formatting off.
function richToPlain(text) {
    return parseRich(text)
        .flatMap((b) => b.kind === "p"
        ? [b.inlines.map((x) => x.text).join("")]
        : b.items.map((it, i) => `${b.kind === "ul" ? "• " : `${(b.start ?? 1) + i}. `}${it.inlines.map((x) => x.text).join("")}`))
        .join("\n");
}
// Plain text made safe to read as markup (markers already in it stay as typed). {field} and {=formula} tokens are
// read as they are, so only the text around them is escaped.
function plainToRich(text) {
    return (text || "")
        .split("\n")
        .map((line) => line
        .split(/(\{[^{}]*\})/)
        .map((part, i) => (i % 2 ? part : part.replace(/([*_\\])/g, "\\$1")))
        .join("")
        .replace(/^(\[|- |• |\d+\. )/, "\\$1"))
        .join("\n");
}

// EXTERNAL MODULE: ./node_modules/qrcode-generator/qrcode.js
var qrcode = __webpack_require__(873);
var qrcode_default = /*#__PURE__*/__webpack_require__.n(qrcode);
;// ./src/template-builder/barcode.tsx


// The default encoder keeps only the low byte of each character ("汉" became "I"); UTF-8 leaves ASCII unchanged.
(qrcode_default()).stringToBytes = (qrcode_default()).stringToBytesFuncs["UTF-8"];
// Code 128 (set B) bar widths for values 0–106; 106 is the stop pattern.
const CODE128 = ("212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 " +
    "123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 " +
    "232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 " +
    "313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 " +
    "111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 " +
    "111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 " +
    "114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112").split(" ");
const Unprintable = ({ why }) => (0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-code-missing", title: why });
function Barcode({ text, height = 40 }) {
    if (/[^\x20-\x7e]/.test(text || ""))
        return (0,jsx_runtime_namespaceObject.jsx)(Unprintable, { why: "Code 128 can hold only basic letters, digits and symbols" });
    const chars = [...(text || " ")].map((ch) => ch.charCodeAt(0) - 32);
    const checksum = chars.reduce((sum, v, i) => sum + v * (i + 1), 104) % 103;
    const codes = [104, ...chars, checksum, 106];
    const bars = [];
    let x = 10;
    codes.forEach((code) => [...CODE128[code]].forEach((w, i) => {
        if (i % 2 === 0)
            bars.push({ x, w: Number(w) });
        x += Number(w);
    }));
    const width = x + 10;
    return ((0,jsx_runtime_namespaceObject.jsxs)("svg", { viewBox: `0 0 ${width} ${height}`, width: "100%", height: "100%", preserveAspectRatio: "none", role: "img", "aria-label": `Barcode ${text}`, children: [(0,jsx_runtime_namespaceObject.jsx)("rect", { width: width, height: height, fill: "#fff" }), bars.map((b, i) => ((0,jsx_runtime_namespaceObject.jsx)("rect", { x: b.x, y: 0, width: b.w, height: height, fill: "#000" }, i)))] }));
}
function QrCode({ text }) {
    const qr = qrcode_default()(0, "M");
    try {
        qr.addData(text || " ");
        qr.make();
    }
    catch {
        return (0,jsx_runtime_namespaceObject.jsx)(Unprintable, { why: "The text is too long for a QR code" });
    }
    const n = qr.getModuleCount();
    const cells = [];
    for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++)
            if (qr.isDark(r, c))
                cells.push(`M${c + 2} ${r + 2}h1v1h-1z`);
    return ((0,jsx_runtime_namespaceObject.jsxs)("svg", { viewBox: `0 0 ${n + 4} ${n + 4}`, width: "100%", height: "100%", shapeRendering: "crispEdges", role: "img", "aria-label": `QR code ${text}`, children: [(0,jsx_runtime_namespaceObject.jsx)("rect", { width: n + 4, height: n + 4, fill: "#fff" }), (0,jsx_runtime_namespaceObject.jsx)("path", { d: cells.join(""), fill: "#000" })] }));
}

;// ./src/template-builder/blocks.tsx







function resolveText(text, state, item) {
    const { mode, values, index } = state;
    return splitTokens(text || "")
        .map((part) => {
        if (part.kind === "text")
            return part.text;
        if (part.kind === "formula") {
            if (mode === "names")
                return `[= ${part.expr}]`;
            if (!canSeeFormula(state, part.expr))
                return "Ø";
            return formatFormulaResult(evaluateFormula(part.expr, { values, item, listOf: listOf(index), convert: converterFor(values), grouping: state.grouping }).value, state.grouping);
        }
        if (mode === "names")
            return `[${index[part.key]?.label ?? part.key}]`;
        if (!canSee(state, part.key))
            return "Ø";
        return formatVisible(state, lookup(values, part.key, item), part.key, "auto", values, item);
    })
        .join("");
}
function Marked({ marks, children }) {
    let out = children;
    if (marks.includes("u"))
        out = (0,jsx_runtime_namespaceObject.jsx)("u", { children: out });
    if (marks.includes("i"))
        out = (0,jsx_runtime_namespaceObject.jsx)("em", { children: out });
    if (marks.includes("b"))
        out = (0,jsx_runtime_namespaceObject.jsx)("strong", { children: out });
    return (0,jsx_runtime_namespaceObject.jsx)(jsx_runtime_namespaceObject.Fragment, { children: out });
}
function RichText({ text, mask }) {
    const line = (l) => l.inlines.map((x, i) => ((0,jsx_runtime_namespaceObject.jsx)(Marked, { marks: x.marks, children: (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: x.text, mask: mask }) }, i)));
    return ((0,jsx_runtime_namespaceObject.jsx)(jsx_runtime_namespaceObject.Fragment, { children: parseRich(text).map((b, i) => b.kind === "p" ? ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-rich__p", style: b.align ? { textAlign: b.align } : undefined, children: b.inlines.length ? line(b) : (0,jsx_runtime_namespaceObject.jsx)("br", {}) }, i)) : b.kind === "ul" ? ((0,jsx_runtime_namespaceObject.jsx)("ul", { className: "cms-rich__list", children: b.items.map((it, j) => ((0,jsx_runtime_namespaceObject.jsx)("li", { style: it.align ? { textAlign: it.align } : undefined, children: line(it) }, j))) }, i)) : ((0,jsx_runtime_namespaceObject.jsx)("ol", { className: "cms-rich__list", start: b.start, children: b.items.map((it, j) => ((0,jsx_runtime_namespaceObject.jsx)("li", { style: it.align ? { textAlign: it.align } : undefined, children: line(it) }, j))) }, i))) }));
}
function TextBlock(p) {
    const state = useRenderState();
    const text = state.mode === "values" && p.hide_empty_lines ? linesWithValues(state, p.text) : p.text;
    return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: (0,jsx_runtime_namespaceObject.jsx)("div", { className: `cms-text${p.rich ? " cms-text--rich" : ""}`, children: p.rich ? (0,jsx_runtime_namespaceObject.jsx)(RichText, { text: text, mask: p.rules?.if_cant_see }) : (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: text, mask: p.rules?.if_cant_see }) }) }));
}
const JOIN = { comma: ", ", space: " ", newline: "\n", slash: " / " };
function FieldBlock(p) {
    const state = useRenderState();
    const { mode, values, index } = state;
    const filled = (p.values || []).filter((v) => v.key);
    const label = (mode === "values" && (p.label_rules || []).find((r) => r.when.key && conditionHolds(state, r.when))?.label) || p.label;
    let content;
    if (!filled.length)
        content = (0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-placeholder", children: "Pick a field" });
    else if (mode === "names")
        content = ((0,jsx_runtime_namespaceObject.jsx)(jsx_runtime_namespaceObject.Fragment, { children: filled.map((v, i) => ((0,jsx_runtime_namespaceObject.jsxs)("span", { children: [i > 0 && JOIN[p.join], v.prefix, (0,jsx_runtime_namespaceObject.jsx)(Chip, { k: v.key }), v.suffix] }, i))) }));
    else {
        const missing = filled.filter((v) => state.required?.includes(v.key) && canSee(state, v.key) && isEmpty(lookup(values, v.key)));
        const parts = filled
            .map((v) => {
            if (!canSee(state, v.key))
                return p.rules?.if_cant_see === "blank" ? "" : "Ø";
            const text = formatVisible(state, lookup(values, v.key), v.key, p.format, values, undefined, p.format_options);
            return text ? `${v.prefix ?? ""}${text}${v.suffix ?? ""}` : "";
        })
            .filter(Boolean);
        const text = parts.join(JOIN[p.join]);
        if (missing.length)
            content = ((0,jsx_runtime_namespaceObject.jsxs)(jsx_runtime_namespaceObject.Fragment, { children: [text && `${text}${JOIN[p.join]}`, missing.map((v, i) => ((0,jsx_runtime_namespaceObject.jsxs)("span", { className: "cms-missing", title: "Required: fill it on the record before printing", children: [i > 0 && JOIN[p.join], index[v.key]?.label ?? v.key] }, v.key)))] }));
        else {
            if (!text && p.if_empty === "hide" && !p.editing)
                return null;
            content = text || (p.if_empty === "dash" ? "–" : "");
        }
    }
    const showLabel = p.label_position !== "none" && (label || p.box_no);
    return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: (0,jsx_runtime_namespaceObject.jsxs)("div", { className: `cms-field cms-field--${p.label_position}`, children: [showLabel && ((0,jsx_runtime_namespaceObject.jsxs)("span", { className: "cms-field__label", children: [p.box_no && (0,jsx_runtime_namespaceObject.jsx)("b", { className: "cms-field__no", children: p.box_no }), label] })), (0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-field__value", children: content })] }) }));
}
function ImageBlock(p) {
    const state = useRenderState();
    const { mode, values, assets } = state;
    const src = p.source === "field" ? (mode === "values" && canSee(state, p.image_key) ? safeSrc(values[p.image_key]) : "") : p.source === "upload" ? assets?.[p.asset_id ?? ""] ?? "" : safeSrc(p.url);
    const box = {
        width: `${p.width_mm}mm`,
        maxWidth: "100%",
        ...(p.height_mm ? { height: `${p.height_mm}mm`, objectFit: p.fit ?? "contain" } : {}),
        ...(p.border ? { border: "var(--cms-box-border, 0.6pt) solid #333", padding: "0.5mm" } : {}),
    };
    if (!src && mode === "values" && !p.editing) {
        if (p.if_missing !== "text" || !p.missing_text)
            return (0,jsx_runtime_namespaceObject.jsx)(jsx_runtime_namespaceObject.Fragment, {});
        return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: (0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-image__missing", children: p.missing_text }) }));
    }
    return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: src ? ((0,jsx_runtime_namespaceObject.jsx)("img", { src: src, alt: "", style: box })) : ((0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-image__placeholder", style: { width: `${p.width_mm}mm`, ...(p.height_mm ? { height: `${p.height_mm}mm` } : {}) }, children: p.source === "field" && p.image_key ? (0,jsx_runtime_namespaceObject.jsx)(Chip, { k: p.image_key }) : p.source === "upload" && p.asset_id ? "Image not found" : "Logo / image" })) }));
}
function SignatureBlock(p) {
    const state = useRenderState();
    const { mode, values } = state;
    const img = p.image_key && mode === "values" && canSee(state, p.image_key) ? safeSrc(values[p.image_key]) : "";
    return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: { align: "right", ...p.style }, editing: p.editing, usedKeys: p.usedKeys, children: (0,jsx_runtime_namespaceObject.jsxs)("div", { className: "cms-signature", children: [p.above && ((0,jsx_runtime_namespaceObject.jsx)("div", { children: (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: p.above }) })), (0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-signature__space", style: { height: `${p.space_mm}mm` }, children: img && (0,jsx_runtime_namespaceObject.jsx)("img", { src: img, alt: "" }) }), (0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-signature__line" }), (0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-signature__label", children: p.label }), p.below && ((0,jsx_runtime_namespaceObject.jsx)("div", { children: (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: p.below }) }))] }) }));
}
function DividerBlock(p) {
    const length = Math.min(100, Math.max(5, p.length_pct ?? 100));
    const align = p.style?.align ?? "left";
    return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: (0,jsx_runtime_namespaceObject.jsx)("hr", { className: "cms-divider", style: {
                borderTop: `${p.line === "double" ? Math.max(3, p.thickness_pt * 3) : p.thickness_pt}pt ${p.line} currentColor`,
                width: `${length}%`,
                marginTop: p.space_above_mm ? `${p.space_above_mm}mm` : undefined,
                marginLeft: align === "left" ? 0 : "auto",
                marginRight: align === "right" ? 0 : "auto",
            } }) }));
}
function CheckboxBlock(p) {
    const state = useRenderState();
    const ticked = state.mode === "values" && (p.ticked_when?.rules || []).some((r) => r.key) && groupHolds(state, p.ticked_when);
    const box = (0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-check__box", children: ticked ? "✓" : "" });
    return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: (0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-check", children: p.layout === "label_first" ? ((0,jsx_runtime_namespaceObject.jsxs)(jsx_runtime_namespaceObject.Fragment, { children: [(0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: p.label }), " ", box] })) : ((0,jsx_runtime_namespaceObject.jsxs)(jsx_runtime_namespaceObject.Fragment, { children: [box, " ", (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: p.label })] })) }) }));
}
function TermsBlock(p) {
    const state = useRenderState();
    const { mode, values } = state;
    let items;
    if (p.source === "text")
        items = (p.text || "").split("\n").filter((l) => l.trim());
    else if (p.source === "clauses" || mode === "names")
        items = [];
    else if (!canSee(state, p.text_key))
        items = p.rules?.if_cant_see === "blank" ? [] : ["Ø"];
    else
        items = String(values[p.text_key] ?? "").split("\n").filter((l) => l.trim());
    const line = (t) => (p.source === "text" ? (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: t }) : t);
    return ((0,jsx_runtime_namespaceObject.jsxs)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: [p.heading && (0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-terms__heading", children: p.heading }), p.source === "field" && mode === "names" ? ((0,jsx_runtime_namespaceObject.jsx)(Chip, { k: p.text_key })) : items.length ? (p.numbered ? ((0,jsx_runtime_namespaceObject.jsx)("ol", { className: "cms-terms", style: p.columns === 2 ? { columnCount: 2, columnGap: "6mm" } : undefined, children: items.map((t, i) => ((0,jsx_runtime_namespaceObject.jsx)("li", { children: line(t) }, i))) })) : ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-terms", style: p.columns === 2 ? { columnCount: 2, columnGap: "6mm" } : undefined, children: items.map((t, i) => ((0,jsx_runtime_namespaceObject.jsx)("p", { children: line(t) }, i))) }))) : (p.editing && (0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-placeholder", children: p.source === "clauses" ? "The clause library was removed: choose Typed here and type the terms" : "Type the terms, one per line" }))] }));
}
// The local clock as an ISO date-time. toISOString() is UTC, which is still yesterday in the early morning east of it.
function localNow() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function PageNoBlock(p) {
    const { page, values } = useRenderState();
    const today = formatValue(values[PRINTED_ON_KEY] || localNow(), { key: "", label: "", type: "date", groupLabel: "" }, p.date_format === "auto" ? "date" : p.date_format);
    const offset = (p.start_at ?? 1) - 1;
    const numbers = { "{page}": (page?.number ?? 1) + offset, "{pages}": (page?.total ?? 1) + offset };
    // data-cms-field lets the Word file use real page-number fields (they follow edits made in Word); a block that
    // starts at another number keeps typed numbers, which a plain field cannot offset.
    const parts = (p.text || "").replace(/\{today\}/g, today).split(/(\{page\}|\{pages\})/);
    return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: parts.map((part, i) => part === "{page}" || part === "{pages}" ? ((0,jsx_runtime_namespaceObject.jsx)("span", { "data-cms-field": offset ? undefined : part === "{page}" ? "page" : "pages", children: numbers[part] }, i)) : (part && (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: part }, i))) }));
}
function QrBlock(p) {
    const state = useRenderState();
    const text = resolveText(p.content, state);
    const box = p.kind === "qr" ? { width: `${p.size_mm}mm`, height: `${p.size_mm}mm` } : { width: `${p.size_mm * 2.5}mm`, height: `${p.size_mm * 0.6}mm` };
    return ((0,jsx_runtime_namespaceObject.jsxs)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: [(0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-qr", style: box, children: p.kind === "qr" ? (0,jsx_runtime_namespaceObject.jsx)(QrCode, { text: text }) : (0,jsx_runtime_namespaceObject.jsx)(Barcode, { text: text }) }), p.caption && ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-qr__caption", children: (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: p.caption }) }))] }));
}
function RouteBlock(p) {
    const { mode, values, index } = useRenderState();
    const items = mode === "values" ? listValue(values[p.stops_list]) : [undefined, undefined, undefined];
    const rows = [];
    items.forEach((it, i) => {
        if (i % Math.max(1, p.wrap_after) === 0)
            rows.push([]);
        rows[rows.length - 1].push(it);
    });
    return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: !p.stops_list ? ((0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-placeholder", children: "Pick the list of stops" })) : (rows.map((row, r) => ((0,jsx_runtime_namespaceObject.jsxs)("div", { className: "cms-route", children: [row.map((item, i) => ((0,jsx_runtime_namespaceObject.jsxs)("span", { className: "cms-route__item", children: [(r > 0 || i > 0) && (0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-route__arrow", children: "\u2192" }), (0,jsx_runtime_namespaceObject.jsxs)("span", { className: "cms-route__stop", children: [(0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-route__name", children: mode === "names" && i === 0 && r === 0 ? (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: p.stop_text }) : (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: p.stop_text, item: item }) }), p.date_text && ((0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-route__date", children: (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: p.date_text, item: item }) }))] })] }, i))), mode === "names" && r === 0 && (0,jsx_runtime_namespaceObject.jsxs)("span", { className: "cms-route__hint", children: ["\u2026 one stop for each ", index[p.stops_list]?.label ?? p.stops_list] })] }, r)))) }));
}
function StampVisual(p) {
    const { assets } = useRenderState();
    const img = p.source === "upload" ? assets?.[p.asset_id ?? ""] ?? "" : p.source === "image" ? safeSrc(p.url) : "";
    const style = {
        right: `${p.right_mm}mm`,
        bottom: `${p.bottom_mm}mm`,
        width: `${p.size_mm}mm`,
        height: `${p.size_mm}mm`,
        transform: `rotate(${p.rotate}deg)`,
        color: p.color,
        borderColor: p.color,
        ...(p.opacity_pct !== undefined && p.opacity_pct < 100 ? { opacity: Math.max(5, p.opacity_pct) / 100 } : {}),
    };
    return ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-stamp", style: style, children: img ? ((0,jsx_runtime_namespaceObject.jsx)("img", { src: img, alt: "" })) : ((0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-stamp__text", children: (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: p.text }) })) }));
}
function WatermarkVisual(p) {
    return ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-watermark", style: { opacity: p.opacity / 100, fontSize: `${p.size_pt}pt`, transform: `translate(-50%, -50%) rotate(${p.rotate}deg)` }, children: (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: p.text }) }));
}
// Pinned items are drawn by the page; in the flow they leave only a marker while editing.
function PinnedMarker({ label, rules, editing, usedKeys }) {
    if (!editing)
        return null;
    return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: rules, editing: editing, usedKeys: usedKeys, children: (0,jsx_runtime_namespaceObject.jsxs)("div", { className: "cms-pinned-marker", children: ["Pinned \u00B7 ", label] }) }));
}
const align = (a) => (a ? { align: a } : {});
function BadgesBlock(p) {
    const state = useRenderState();
    const shown = (p.items || []).filter((b) => b.label && (state.mode === "names" || !b.when?.key || conditionHolds(state, b.when)));
    if (!shown.length && !p.editing)
        return null;
    return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: (0,jsx_runtime_namespaceObject.jsxs)("span", { className: "cms-badges", children: [shown.map((b, i) => ((0,jsx_runtime_namespaceObject.jsx)("span", { className: `cms-badge-print cms-badge-print--${p.look}`, children: (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: b.label }) }, i))), !shown.length && (0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-placeholder", children: "Add badges in Content" })] }) }));
}
const pageTokens = (text, page, total) => (text || "").replace(/\{page\}/g, String(page)).replace(/\{pages\}/g, String(total));
function MarginTextVisual(p) {
    const { page } = useRenderState();
    const box = {
        top: `${p.inset_mm}mm`,
        bottom: `${p.inset_mm}mm`,
        [p.side]: `${p.offset_mm}mm`,
        justifyContent: p.position === "top" ? "flex-start" : p.position === "bottom" ? "flex-end" : "center",
    };
    const text = {
        writingMode: "vertical-rl",
        transform: `translateX(${p.side === "left" ? "-50%" : "50%"})${p.direction === "up" ? " rotate(180deg)" : ""}`,
        fontSize: `${p.size_pt}pt`,
        fontWeight: p.bold ? 700 : 400,
        color: p.color,
    };
    return ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-margin", style: box, children: (0,jsx_runtime_namespaceObject.jsx)("span", { style: text, children: (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: pageTokens(p.text, page?.number ?? 1, page?.total ?? 1) }) }) }));
}

;// ./src/template-builder/fieldSearch.ts
// What a picked field adds to the text between { and }: a list prints as its number of items.
const insertKey = (key, index) => (index[key]?.type === "list" && !key.startsWith("=") ? `=count(${key})` : key);
function insertField(text, spot, key) {
    return { text: `${text.slice(0, spot.at)}{${key}}${text.slice(spot.brace ? spot.at + 1 : spot.end)}`, caret: spot.at + key.length + 2 };
}
function leaveSearch(text, spot, how) {
    if (!spot.brace)
        return { text, caret: spot.at };
    if (how === "remove_brace" && text[spot.at] === "{")
        return { text: text.slice(0, spot.at) + text.slice(spot.at + 1), caret: spot.at };
    return { text, caret: spot.at + 1 };
}
// Deleting the search text back to empty returns to the text, leaving the "{" that opened the search.
function exitOnQueryChange(prev, next) {
    return prev !== "" && next === "" ? "keep_brace" : null;
}
// Backspace on an empty search deletes the "{" itself, as it would in the text; Escape just goes back.
function exitOnKey(key, query) {
    if (key === "Backspace" && query === "")
        return "remove_brace";
    if (key === "Escape")
        return "keep_brace";
    return null;
}
// Where a "{" was just typed (its index), or null when the change was anything else. Typing over a selection counts:
// the text before the caret is unchanged, and the text after it is the old text after the selection. inputType is
// the browser's (a deletion never types a brace); without it, a shorter text whose brace was already there before
// the caret is a deletion too.
function typedBrace(prev, next, caret, inputType) {
    const at = caret - 1;
    if (inputType?.startsWith("delete"))
        return null;
    if (at < 0 || next[at] !== "{" || next.length > prev.length + 1)
        return null;
    if (!inputType && next.length < prev.length && prev[at] === "{")
        return null;
    if (next.slice(0, at) !== prev.slice(0, at))
        return null;
    const after = next.slice(caret);
    return prev.endsWith(after) && prev.length - after.length >= at ? at : null;
}

;// ./src/template-builder/ui.tsx
/* unused harmony import specifier */ var useContext;


const isGroup = (o) => "options" in o;
function NativeButton({ children, onClick, disabled, kind = "default", size, active, danger, title, "aria-label": ariaLabel }) {
    const className = kind === "link"
        ? `cms-link${danger ? " cms-link--danger" : ""}`
        : kind === "text"
            ? "cms-icon-btn"
            : `cms-btn${size === "small" ? " cms-btn--sm" : ""}${active || kind === "primary" ? " is-on" : ""}`;
    return ((0,jsx_runtime_namespaceObject.jsx)("button", { type: "button", className: className, disabled: disabled, title: title, "aria-label": ariaLabel, onClick: onClick, children: children }));
}
function NativeSelect({ value, options, onChange, disabled, width, className, "aria-label": ariaLabel }) {
    const option = (o) => ((0,jsx_runtime_namespaceObject.jsx)("option", { value: o.value, children: o.label }, o.value));
    return ((0,jsx_runtime_namespaceObject.jsx)("select", { className: `cms-input${className ? ` ${className}` : ""}`, style: width !== undefined ? { width } : undefined, value: value, disabled: disabled, "aria-label": ariaLabel, onChange: (e) => onChange(e.target.value), children: options.map((o) => isGroup(o) ? ((0,jsx_runtime_namespaceObject.jsx)("optgroup", { label: o.label, children: o.options.map(option) }, o.label)) : (option(o))) }));
}
// The builder's flex rows size icon and link buttons by these classes, whatever the host renders.
function withLayout(Host) {
    return function HostButton(props) {
        const layout = props.kind === "text" || props.kind === "link" ? `cms-act--${props.kind}` : "";
        return (0,jsx_runtime_namespaceObject.jsx)(Host, { ...props, className: [layout, props.className].filter(Boolean).join(" ") || undefined });
    };
}
const uiState = (ui) => ({
    Button: ui?.Button ? withLayout(ui.Button) : NativeButton,
    Select: ui?.Select ?? NativeSelect,
    hostSelect: !!ui?.Select,
});
const UiContext = (0,external_react_namespaceObject.createContext)(uiState());
const useUi = () => useContext(UiContext);

;// ./src/template-builder/fields.tsx
/* unused harmony import specifier */ var _jsxs;
/* unused harmony import specifier */ var _jsx;
/* unused harmony import specifier */ var _Fragment;
/* unused harmony import specifier */ var useState;
/* unused harmony import specifier */ var useEffect;
/* unused harmony import specifier */ var useMemo;
/* unused harmony import specifier */ var useRef;
/* unused harmony import specifier */ var useSyncExternalStore;
/* unused harmony import specifier */ var fields_cellFocus;
/* unused harmony import specifier */ var createPortal;
/* unused harmony import specifier */ var fields_letterAt;
/* unused harmony import specifier */ var fields_leaveSearch;
/* unused harmony import specifier */ var fields_insertField;
/* unused harmony import specifier */ var fields_insertKey;
/* unused harmony import specifier */ var fields_typedBrace;
/* unused harmony import specifier */ var fields_spanCells;
/* unused harmony import specifier */ var fields_insertRow;
/* unused harmony import specifier */ var fields_shiftRowIndexes;
/* unused harmony import specifier */ var fields_deleteRow;
/* unused harmony import specifier */ var fields_insertColumn;
/* unused harmony import specifier */ var fields_shiftColumns;
/* unused harmony import specifier */ var fields_deleteColumn;
/* unused harmony import specifier */ var fields_parseClipboardTable;
/* unused harmony import specifier */ var fields_cellPreview;
/* unused harmony import specifier */ var fields_styleRange;
/* unused harmony import specifier */ var fields_setSpan;
/* unused harmony import specifier */ var fields_useUi;
/* unused harmony import specifier */ var fields_CONDITION_OPS;
/* unused harmony import specifier */ var fields_PRINT_ON;
/* unused harmony import specifier */ var fields_VALUE_FORMATS;
/* unused harmony import specifier */ var fields_OPTION_PREFIX;
/* unused harmony import specifier */ var fields_TYPE_QUANTITY;
/* unused harmony import specifier */ var fields_DEFAULT_LIST_MORE;
/* unused harmony import specifier */ var fields_checkImageFile;
/* unused harmony import specifier */ var fields_lineFormat;
/* unused harmony import specifier */ var fields_toggleMark;
/* unused harmony import specifier */ var fields_setList;
/* unused harmony import specifier */ var fields_setAlign;
/* unused harmony import specifier */ var fields_SIZE_EM;
/* unused harmony import specifier */ var PX_PER;
/* unused harmony import specifier */ var toPx;
/* unused harmony import specifier */ var fromPx;














const FieldsContext = (0,external_react_namespaceObject.createContext)({
    groups: [],
    system: [],
    index: {},
    readOnly: false,
    users: [],
    parts: { headers: [], footers: [] },
    letterheads: {},
});
const useFields = () => (0,external_react_namespaceObject.useContext)(FieldsContext);
const scalar = (v) => v.type !== "list";
function optionGroups(groups, system, filter, listKey, itemsOnly = false) {
    const out = [];
    if (listKey) {
        const all = groups.flatMap((g) => g.variables.flatMap((v) => [v, ...(v.fields || [])]));
        const list = all.find((v) => v.key === listKey);
        const fields = (list?.fields || []).flatMap((f) => (f.type === "list" ? [f, ...(f.fields || [])] : [f]));
        const usable = itemsOnly ? fields.filter((f) => f.type !== "list" && (filter === scalar || filter(f))) : fields.filter(filter);
        if (usable.length)
            out.push({ label: `Each ${list.label}`, options: usable.map((f) => ({ key: f.key, label: f.label, type: f.type })) });
    }
    if (itemsOnly)
        return out;
    groups.forEach((g) => {
        const options = g.variables.filter(filter).map((v) => ({ key: v.key, label: v.label, type: v.type }));
        if (options.length)
            out.push({ label: g.label, options });
    });
    const sys = system.filter(filter).map((v) => ({ key: v.key, label: v.label, type: v.type }));
    if (sys.length)
        out.push({ label: "Document", options: sys });
    return out;
}
const matches = (o, q) => {
    const s = q.trim().toLowerCase();
    return !s || o.label.toLowerCase().includes(s) || o.key.toLowerCase().includes(s);
};
function Row({ label, hint, children }) {
    return (_jsxs("div", { className: "cms-row", children: [_jsx("div", { className: "cms-row__label", children: label }), _jsxs("div", { className: "cms-row__control", children: [children, hint && _jsx("div", { className: "cms-row__hint", children: hint })] })] }));
}
function Seg({ value, options, onChange }) {
    const { readOnly } = useFields();
    return (_jsx("div", { className: "cms-seg", role: "radiogroup", children: options.map((o) => (_jsx("button", { type: "button", role: "radio", "aria-checked": o.value === value, className: o.value === value ? "is-on" : "", disabled: readOnly, onClick: () => onChange(o.value), children: o.label }, String(o.value)))) }));
}
function Toggle({ checked, onChange, label }) {
    const { readOnly } = useFields();
    return (_jsxs("label", { className: "cms-toggle", children: [_jsx("input", { type: "checkbox", checked: !!checked, disabled: readOnly, onChange: (e) => onChange(e.target.checked) }), _jsx("span", { children: label })] }));
}
function TextInput({ value, onChange, placeholder }) {
    const { readOnly } = useFields();
    return _jsx("input", { className: "cms-input", value: value ?? "", placeholder: placeholder, readOnly: readOnly, onChange: (e) => onChange(e.target.value) });
}
const parseList = (text) => text
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
// A comma-separated list. It keeps the text as typed, so a comma or space just typed is not removed before the
// next item.
function ListInput({ value, onChange }) {
    const { readOnly } = useFields();
    const [text, setText] = useState(() => value.join(", "));
    const joined = value.join("\n");
    useEffect(() => {
        if (parseList(text).join("\n") !== joined)
            setText(value.join(", "));
    }, [joined]);
    return (_jsx("input", { className: "cms-input", value: text, readOnly: readOnly, onChange: (e) => {
            setText(e.target.value);
            onChange(parseList(e.target.value));
        } }));
}
// Measures are stored in mm / pt and shown in px with a slider (see units.ts).

function PxSlider({ px, lo, hi, label, onPx }) {
    const { readOnly } = useFields();
    const [draft, setDraft] = useState(null);
    const clamp = (n) => Math.min(hi, Math.max(lo, Math.round(n)));
    return (_jsxs("div", { className: "cms-pxrange", children: [_jsx("input", { type: "range", className: "cms-pxrange__slider", "aria-label": label, min: lo, max: hi, step: 1, value: clamp(px), disabled: readOnly, onChange: (e) => onPx(clamp(Number(e.target.value))) }), _jsx("input", { className: "cms-input cms-input--num cms-pxrange__num", type: "number", "aria-label": `${label} in px`, min: lo, max: hi, step: 1, readOnly: readOnly, value: draft ?? String(clamp(px)), onChange: (e) => {
                    setDraft(e.target.value);
                    const n = Number(e.target.value);
                    if (e.target.value !== "" && Number.isFinite(n) && n >= lo && n <= hi)
                        onPx(Math.round(n));
                }, onBlur: () => setDraft(null) }), _jsx("span", { className: "cms-pxrange__unit", children: "px" })] }));
}
// A length kept in mm or pt, edited in px. min / max are in the stored unit.
function PxRange({ value, unit, min, max, label = "Size", onChange }) {
    const lo = Math.ceil(min * PX_PER[unit]);
    const hi = Math.floor(max * PX_PER[unit]);
    const px = Number.isFinite(value) ? toPx(value, unit) : lo;
    return _jsx(PxSlider, { px: px, lo: lo, hi: hi, label: label, onPx: (n) => (n === px ? undefined : onChange(Math.min(max, Math.max(min, fromPx(n, unit))))) });
}
const TEXT_PX = (/* unused pure expression or super */ null && ({ min: 6, max: 72 }));
const PRESETS = (/* unused pure expression or super */ null && (["S", "M", "L", "XL"]));
// Text size: a px slider, plus the S / M / L / XL presets (relative to the template's base size) saved designs use.
function TextSizeRange({ size, sizePx, onChange }) {
    const { readOnly, basePt } = useFields();
    const basePx = ((basePt ?? 9) * 96) / 72;
    const px = sizePx && sizePx > 0 ? sizePx : Math.round(fields_SIZE_EM[size ?? "M"] * basePx);
    return (_jsxs("div", { className: "cms-textsize", children: [_jsx(PxSlider, { px: px, lo: TEXT_PX.min, hi: TEXT_PX.max, label: "Text size", onPx: (n) => onChange({ size: undefined, size_px: n }) }), _jsx("div", { className: "cms-seg cms-textsize__presets", role: "radiogroup", "aria-label": "Text size presets", children: PRESETS.map((p) => (_jsx("button", { type: "button", role: "radio", "aria-checked": !sizePx && (size ?? "M") === p, className: !sizePx && (size ?? "M") === p ? "is-on" : "", disabled: readOnly, title: `${Math.round(fields_SIZE_EM[p] * basePx)} px`, onClick: () => onChange({ size: p === "M" ? undefined : p, size_px: undefined }), children: p }, p))) })] }));
}
function NumberInput({ value, onChange, min, max, step }) {
    const { readOnly } = useFields();
    return (_jsx("input", { className: "cms-input cms-input--num", type: "number", value: Number.isFinite(value) ? value : "", min: min, max: max, step: step, readOnly: readOnly, onChange: (e) => onChange(Number(e.target.value)) }));
}
function Select({ value, options, onChange }) {
    const { readOnly } = useFields();
    const ui = fields_useUi();
    return (_jsx(ui.Select, { value: String(value), disabled: readOnly, options: options.map((o) => ({ value: String(o.value), label: o.label })), onChange: (v) => {
            const o = options.find((x) => String(x.value) === v);
            if (o)
                onChange(o.value);
        } }));
}
function VariableSelect({ value, onChange, filter = scalar, listKey, placeholder = "Pick a field", allowNone, itemsOnly, }) {
    const { groups, system, index, readOnly } = useFields();
    const ui = fields_useUi();
    const [query, setQuery] = useState("");
    const all = useMemo(() => optionGroups(groups, system, filter, listKey, itemsOnly), [groups, system, filter, listKey, itemsOnly]);
    // A host Select searches by itself; the native one gets a search box above it.
    const nativeSearch = !ui.hostSelect && !readOnly && all.reduce((n, g) => n + g.options.length, 0) > 12;
    const shown = all.map((g) => ({ ...g, options: g.options.filter((o) => !nativeSearch || matches(o, query)) })).filter((g) => g.options.length);
    return (_jsxs("div", { className: "cms-vs", children: [nativeSearch && _jsx("input", { className: "cms-input cms-vs__search", placeholder: "Search fields", value: query, onChange: (e) => setQuery(e.target.value) }), _jsx(ui.Select, { value: value || "", disabled: readOnly, searchable: true, placeholder: allowNone ? undefined : placeholder, onChange: onChange, options: [
                    { value: "", label: allowNone ? "None" : placeholder },
                    ...(value && !index[value] ? [{ value, label: `${value} (not in this catalogue)` }] : []),
                    ...shown.map((g) => ({ label: g.label, options: g.options.map((o) => ({ value: o.key, label: o.label })) })),
                ] })] }));
}
// Typing "{" opens a field picker at the caret; picking inserts {key}.
function scrollParentBottom(el) {
    for (let p = el.parentElement; p; p = p.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(p).overflowY))
            return Math.min(p.getBoundingClientRect().bottom, window.innerHeight);
    }
    return window.innerHeight;
}
// anchor: show the list in a layer next to that element (in its own document, e.g. the canvas frame) instead of under
// the parent; attach marks the layer as part of the canvas tools so Puck leaves its clicks alone.
function FieldPopover({ listKey, onPick, onExit, onDismiss, anchor, attach, }) {
    const { groups, system, index } = useFields();
    const [query, setQuery] = (0,external_react_namespaceObject.useState)("");
    const [active, setActive] = (0,external_react_namespaceObject.useState)(0);
    const [up, setUp] = (0,external_react_namespaceObject.useState)(false);
    const [place, setPlace] = (0,external_react_namespaceObject.useState)(null);
    const box = (0,external_react_namespaceObject.useRef)(null);
    const input = (0,external_react_namespaceObject.useRef)(null);
    (0,external_react_namespaceObject.useEffect)(() => (attach && box.current ? attach(box.current) : undefined), [attach]);
    // A floating list is hidden until placed, and hidden elements cannot take focus, so it is focused once shown.
    (0,external_react_namespaceObject.useEffect)(() => {
        if (anchor && place)
            input.current?.focus();
    }, [anchor, !!place]);
    // Next to the anchor: below it, or above when there is no room below in its window.
    (0,external_react_namespaceObject.useLayoutEffect)(() => {
        const el = box.current;
        if (!anchor || !el)
            return;
        const win = anchor.ownerDocument.defaultView;
        const r = anchor.getBoundingClientRect();
        const height = win?.innerHeight ?? 0;
        const openUp = height - r.bottom < el.offsetHeight + 8 && r.top > el.offsetHeight + 8;
        setPlace({
            position: "fixed",
            left: r.left,
            right: "auto",
            width: Math.max(r.width, 280),
            margin: 0,
            ...(openUp ? { top: "auto", bottom: height - r.top + 4 } : { top: r.bottom + 4, bottom: "auto" }),
        });
        el.scrollIntoView?.({ block: "nearest" });
    }, [anchor]);
    // Opens upward when the list would run past the bottom of its scroll area (e.g. the expanded table's cell editor).
    (0,external_react_namespaceObject.useLayoutEffect)(() => {
        const el = box.current;
        const field = el?.parentElement;
        if (!el || !field || anchor)
            return;
        const below = scrollParentBottom(field) - field.getBoundingClientRect().bottom;
        setUp(below < el.offsetHeight + 8 && field.getBoundingClientRect().top > el.offsetHeight + 8);
    }, []);
    const flat = (0,external_react_namespaceObject.useMemo)(() => optionGroups(groups, system, () => true, listKey).flatMap((g) => g.options.map((o) => ({ ...o, group: g.label }))), [groups, system, listKey]);
    const shown = flat.filter((o) => matches(o, query)).slice(0, 40);
    const pick = (o) => o && onPick(insertKey(o.key, index));
    const layer = ((0,jsx_runtime_namespaceObject.jsxs)("div", { ref: box, className: `cms-pop${up ? " cms-pop--up" : ""}${anchor ? " cms-pop--floating" : ""}`, role: "listbox", style: anchor ? place ?? { position: "fixed", visibility: "hidden" } : undefined, onMouseDown: (e) => e.target !== e.currentTarget.firstChild && e.preventDefault(), children: [(0,jsx_runtime_namespaceObject.jsx)("input", { ref: input, className: "cms-input", autoFocus: true, placeholder: "Type to find a field", value: query, onBlur: onDismiss, onChange: (e) => {
                    const exit = exitOnQueryChange(query, e.target.value);
                    if (exit)
                        return onExit(exit);
                    setQuery(e.target.value);
                    setActive(0);
                }, onKeyDown: (e) => {
                    if (anchor)
                        e.stopPropagation();
                    const exit = exitOnKey(e.key, query);
                    if (exit) {
                        e.preventDefault();
                        onExit(exit);
                        return;
                    }
                    if (e.key === "ArrowDown")
                        setActive((a) => Math.min(a + 1, shown.length - 1));
                    else if (e.key === "ArrowUp")
                        setActive((a) => Math.max(a - 1, 0));
                    else if (e.key === "Enter")
                        pick(shown[active]);
                    else
                        return;
                    e.preventDefault();
                } }), (0,jsx_runtime_namespaceObject.jsxs)("div", { className: "cms-pop__list", children: [shown.map((o, i) => ((0,jsx_runtime_namespaceObject.jsxs)("button", { type: "button", role: "option", "aria-selected": i === active, className: i === active ? "is-on" : "", onMouseDown: (e) => e.preventDefault(), onClick: () => pick(o), children: [(0,jsx_runtime_namespaceObject.jsx)("span", { children: o.label }), (0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-pop__group", children: o.group })] }, `${o.group}-${o.key}`))), !shown.length && (0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-pop__empty", children: "No field matches" })] })] }));
    return anchor ? (0,external_react_dom_namespaceObject.createPortal)(layer, anchor.ownerDocument.body) : layer;
}
function TextWithVariables({ value, onChange, multiline, listKey, rows = 4, rich, }) {
    const { readOnly, index } = useFields();
    const ref = useRef(null);
    // Where the field search was opened: at a typed "{" (brace) or from the { } button over the selection (start..end).
    const [pop, setPop] = useState(null);
    const text = value || "";
    const focusAt = (caret) => setTimeout(() => {
        const el = ref.current;
        if (el) {
            el.focus();
            el.setSelectionRange(caret, caret);
        }
    });
    const finishSearch = (next) => {
        if (next.text !== text)
            onChange(next.text);
        setPop(null);
        focusAt(next.caret);
    };
    const leave = (how) => pop && finishSearch(fields_leaveSearch(text, pop, how));
    const openFromButton = () => {
        const el = ref.current;
        const at = el?.selectionStart ?? text.length;
        setPop({ at, end: el?.selectionEnd ?? at, brace: false });
    };
    const pick = (key) => pop && finishSearch(fields_insertField(text, pop, fields_insertKey(key, index)));
    const common = {
        ref,
        className: "cms-input",
        value: text,
        readOnly,
        onChange: (e) => {
            const next = e.target.value;
            const caret = e.target.selectionStart ?? next.length;
            const brace = fields_typedBrace(text, next, caret, e.nativeEvent?.inputType);
            if (brace !== null)
                setPop({ at: brace, end: brace + 1, brace: true });
            onChange(next);
        },
    };
    const [caret, setCaret] = useState(0);
    const apply = (fn) => {
        const el = ref.current;
        const r = fn(text, el?.selectionStart ?? text.length, el?.selectionEnd ?? text.length);
        onChange(r.text);
        setTimeout(() => {
            const box = ref.current;
            if (box) {
                box.focus();
                box.setSelectionRange(r.start, r.end);
                setCaret(r.start);
            }
        });
    };
    const fmt = fields_lineFormat(text, caret);
    const bar = rich && !readOnly && multiline && (_jsxs("div", { className: "cms-twv__bar", onMouseDown: (e) => e.preventDefault(), children: [_jsx("button", { type: "button", title: "Bold (Ctrl/\u2318+B)", onClick: () => apply((t, s, e) => fields_toggleMark(t, s, e, "b")), children: _jsx("b", { children: "B" }) }), _jsx("button", { type: "button", title: "Italic (Ctrl/\u2318+I)", onClick: () => apply((t, s, e) => fields_toggleMark(t, s, e, "i")), children: _jsx("i", { children: "I" }) }), _jsx("button", { type: "button", title: "Underline (Ctrl/\u2318+U)", onClick: () => apply((t, s, e) => fields_toggleMark(t, s, e, "u")), children: _jsx("u", { children: "U" }) }), _jsx("span", { className: "cms-twv__sep" }), _jsx("button", { type: "button", title: "Bullets", className: fmt.list === "bullet" ? "is-on" : "", onClick: () => apply((t, s, e) => fields_setList(t, s, e, "bullet")), children: "\u2022 List" }), _jsx("button", { type: "button", title: "Numbers", className: fmt.list === "number" ? "is-on" : "", onClick: () => apply((t, s, e) => fields_setList(t, s, e, "number")), children: "1. List" }), _jsx("span", { className: "cms-twv__sep" }), ["left", "center", "right", "justify"].map((a) => (_jsx("button", { type: "button", title: `Align ${a}`, className: fmt.align === a ? "is-on" : "", onClick: () => apply((t, s, e) => fields_setAlign(t, s, e, a)), children: a === "left" ? "⇤" : a === "center" ? "↔" : a === "right" ? "⇥" : "☰" }, a)))] }));
    const keys = (e) => {
        if (!rich || !(e.metaKey || e.ctrlKey))
            return;
        const mark = { b: "b", i: "i", u: "u" }[e.key.toLowerCase()];
        if (!mark)
            return;
        e.preventDefault();
        apply((t, s, en) => fields_toggleMark(t, s, en, mark));
    };
    const track = (e) => setCaret(e.currentTarget.selectionStart ?? 0);
    return (_jsxs("div", { className: `cms-twv${readOnly ? "" : " cms-twv--button"}${bar ? " cms-twv--rich" : ""}`, children: [bar, multiline ? _jsx("textarea", { rows: rows, ...common, onKeyDown: keys, onKeyUp: track, onClick: track }) : _jsx("input", { ...common }), !readOnly && (_jsx("button", { type: "button", className: "cms-twv__btn", title: "Insert a field (or type { in the text)", "aria-label": "Insert a field", onMouseDown: (e) => e.preventDefault(), onClick: () => (pop ? setPop(null) : openFromButton()), children: "{ }" })), pop && !readOnly && _jsx(FieldPopover, { listKey: listKey, onPick: pick, onExit: leave, onDismiss: () => setPop(null) })] }));
}
// max: how many conditions the caller keeps (a badge or label rule keeps one).
function RuleGroupEditor({ value, onChange, listKey, emptyText = "Always – no condition", max, }) {
    const { readOnly } = useFields();
    const { Button } = fields_useUi();
    const group = value || { match: "all", rules: [] };
    const set = (i, patch) => onChange({ ...group, rules: group.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
    return (_jsxs("div", { className: "cms-rules", children: [group.rules.length > 1 && (_jsx(Seg, { value: group.match, onChange: (match) => onChange({ ...group, match }), options: [
                    { value: "all", label: "All of these (AND)" },
                    { value: "any", label: "Any of these (OR)" },
                ] })), !group.rules.length && _jsx("div", { className: "cms-row__hint", children: emptyText }), group.rules.map((r, i) => {
                const op = fields_CONDITION_OPS.find((o) => o.value === r.op) || fields_CONDITION_OPS[0];
                return (_jsxs("div", { className: "cms-rule", children: [i > 0 && _jsx("span", { className: "cms-rule__join", children: group.match === "any" ? "OR" : "AND" }), _jsx(VariableSelect, { value: r.key, onChange: (key) => set(i, { key }), listKey: listKey, filter: () => true, placeholder: "Field to check" }), _jsxs("div", { className: "cms-rule__line", children: [_jsx(Select, { value: r.op, options: fields_CONDITION_OPS.map((o) => ({ value: o.value, label: o.label })), onChange: (v) => set(i, { op: v }) }), op.needsValue && _jsx(TextInput, { value: r.value ?? "", placeholder: "Value", onChange: (v) => set(i, { value: v }) }), !readOnly && (_jsx(Button, { kind: "text", size: "small", "aria-label": "Remove condition", onClick: () => onChange({ ...group, rules: group.rules.filter((_, j) => j !== i) }), children: "\u00D7" }))] })] }, i));
            }), !readOnly && (max === undefined || group.rules.length < max) && (_jsx(Button, { kind: "link", size: "small", onClick: () => onChange({ ...group, rules: [...group.rules, { key: "", op: "is_not_empty" }] }), children: "+ Add a condition" }))] }));
}
function RulesEditor({ value, onChange, pinned }) {
    const { users } = useFields();
    const rules = value || {};
    const permissions = [...new Set(users.flatMap((u) => u.permissions))].sort();
    return (_jsxs(_Fragment, { children: [_jsx(Row, { label: "Show only when", children: _jsx(RuleGroupEditor, { value: rules.show_when, onChange: (show_when) => onChange({ ...rules, show_when }) }) }), _jsx(Row, { label: "Otherwise print", hint: "Printed in its place when the condition above is not met.", children: _jsx(TextInput, { value: rules.otherwise ?? "", placeholder: "Nothing", onChange: (otherwise) => onChange({ ...rules, otherwise }) }) }), _jsx(Row, { label: "Print on", hint: pinned ? "Which pages show this pinned item." : "Repeat blocks such as a compact header, or keep a block for the last page.", children: _jsx(Select, { value: rules.print_on ?? "once", options: fields_PRINT_ON, onChange: (print_on) => onChange({ ...rules, print_on }) }) }), _jsx(Row, { label: "Who can see it", hint: "Users without this permission don't get the block. Try it with Preview as.", children: _jsx(Select, { value: rules.permission ?? "", options: [{ value: "", label: "Everyone" }, ...permissions.map((p) => ({ value: p, label: p }))], onChange: (permission) => onChange({ ...rules, permission: permission || undefined }) }) }), _jsx(Row, { label: "If the user can't see a value", hint: "For fields that need a permission, such as buy and sell amounts.", children: _jsx(Seg, { value: rules.if_cant_see ?? "mask", onChange: (if_cant_see) => onChange({ ...rules, if_cant_see }), options: [
                        { value: "mask", label: "Show Ø" },
                        { value: "blank", label: "Blank" },
                        { value: "hide", label: "Hide block" },
                    ] }) })] }));
}
const key = (r, c) => `${r}:${c}`;
function TableGridEditor({ grid, tableId, onChange, headerRows, repeatList, repeatFrom, repeatTo, subList, subRow, groupTotalRow, }) {
    const { readOnly, index } = useFields();
    const { Button } = fields_useUi();
    const [anchor, setAnchor] = useState(null);
    const [focus, setFocus] = useState(null);
    const shared = useSyncExternalStore(fields_cellFocus.subscribe, fields_cellFocus.get, fields_cellFocus.get);
    useEffect(() => {
        if (!tableId || shared?.tableId !== tableId || (focus?.r === shared.r && focus?.c === shared.c))
            return;
        setAnchor({ r: shared.r, c: shared.c });
        setFocus({ r: shared.r, c: shared.c });
    }, [shared, tableId]);
    useEffect(() => {
        if (tableId && focus)
            fields_cellFocus.set({ tableId, r: focus.r, c: focus.c });
    }, [focus?.r, focus?.c, tableId]);
    const [wide, setWide] = useState(false);
    const columns = Math.max(1, grid.columns);
    const rows = grid.rows.map((row) => ({ ...row, cells: Array.from({ length: columns }, (_, c) => row.cells[c] ?? "") }));
    const cols = grid.cols;
    // The cells each row shows, and how many columns each one covers.
    const shown = (r) => fields_spanCells(rows[r], columns);
    const range = anchor && focus
        ? { r1: Math.min(anchor.r, focus.r), r2: Math.max(anchor.r, focus.r), c1: Math.min(anchor.c, focus.c), c2: Math.max(anchor.c, focus.c) }
        : null;
    const inRange = (r, c) => !!range && r >= range.r1 && r <= range.r2 && c >= range.c1 && c <= range.c2;
    const commit = (next, rowIndexes, column) => onChange({ columns, rows, ...(cols ? { cols } : {}), ...next }, rowIndexes, column);
    const setCell = (r, c, text) => commit({ rows: rows.map((row, i) => (i === r ? { ...row, cells: row.cells.map((t, j) => (j === c ? text : t)) } : row)) });
    const rowList = (r) => (repeatList && r >= repeatFrom && r <= repeatTo ? repeatList : undefined);
    const ix = {
        header_rows: headerRows,
        repeat_from: repeatFrom,
        repeat_to: repeatTo,
        ...(subRow !== undefined ? { sub_row: subRow } : {}),
        ...(groupTotalRow !== undefined ? { group_total_row: groupTotalRow } : {}),
    };
    const addRow = (at) => commit({ rows: fields_insertRow(rows, columns, at) }, fields_shiftRowIndexes(ix, at, 1));
    const removeRow = (at) => rows.length > 1 && commit({ rows: fields_deleteRow(rows, at) }, fields_shiftRowIndexes(ix, at, -1));
    const addCol = (at) => commit({ columns: columns + 1, rows: fields_insertColumn(rows, at), cols: fields_shiftColumns(cols, at, 1) }, undefined, { at, delta: 1 });
    const removeCol = (at) => columns > 1 && commit({ columns: columns - 1, rows: fields_deleteColumn(rows, at), cols: fields_shiftColumns(cols, at, -1) }, undefined, { at, delta: -1 });
    const paste = (r0, c0, text) => {
        const lines = fields_parseClipboardTable(text);
        if (lines.length < 2 && lines[0].length < 2)
            return false;
        const needRows = Math.max(rows.length, r0 + lines.length);
        const needCols = Math.max(columns, c0 + Math.max(...lines.map((l) => l.length)));
        const next = Array.from({ length: needRows }, (_, r) => ({
            ...(rows[r] || {}),
            cells: Array.from({ length: needCols }, (_, c) => {
                const pasted = lines[r - r0]?.[c - c0];
                return pasted !== undefined && r >= r0 && c >= c0 ? pasted : rows[r]?.cells[c] ?? "";
            }),
        }));
        commit({ columns: needCols, rows: next });
        return true;
    };
    const editing = focus && focus.c < rows[focus.r]?.cells.length ? focus : null;
    const preview = (text) => fields_cellPreview(text, (k) => index[k]?.label);
    const minCol = wide ? 140 : 76;
    useEffect(() => {
        if (!wide)
            return;
        // An Escape already handled inside (the field search, a dropdown) doesn't close the wide view.
        const close = (e) => e.key === "Escape" && !e.defaultPrevented && setWide(false);
        window.addEventListener("keydown", close);
        return () => window.removeEventListener("keydown", close);
    }, [wide]);
    const editor = (_jsxs("div", { className: `cms-grid${wide ? " cms-grid--wide" : ""}`, children: [_jsx("div", { className: "cms-grid__scroll", children: _jsxs("div", { className: "cms-grid__table", style: { gridTemplateColumns: `22px repeat(${columns}, minmax(0, 1fr))`, width: `max(100%, ${26 + columns * (minCol + 4)}px)` }, children: [_jsx("span", { className: "cms-grid__corner" }), Array.from({ length: columns }, (_, c) => (_jsx("span", { className: "cms-grid__head", children: fields_letterAt(c) }, c))), rows.map((row, r) => (_jsx(GridLine, { r: r, cells: row.cells, styles: row.styles, shown: shown(r), repeat: rowList(r) ? (subList && r === subRow ? "sub" : "item") : undefined, selected: inRange, onSelect: (c, shift) => {
                                if (shift && anchor)
                                    setFocus({ r, c });
                                else {
                                    setAnchor({ r, c });
                                    setFocus({ r, c });
                                }
                            }, onType: setCell, onPaste: paste, preview: preview, readOnly: readOnly }, r)))] }) }), _jsx("div", { className: "cms-row__hint", children: "Shift-click to select several cells. A cell can span the columns to its right under Column. Paste from Excel or Sheets to fill the grid." }), !readOnly && (_jsxs("div", { className: "cms-grid__actions", children: [_jsx(Button, { size: "small", onClick: () => addRow(focus ? focus.r + 1 : rows.length), children: "+ Row" }), _jsx(Button, { size: "small", onClick: () => addCol(focus ? focus.c + 1 : columns), children: "+ Column" }), _jsx(Button, { size: "small", disabled: !focus || rows.length <= 1, onClick: () => focus && removeRow(focus.r), children: "\u2212 Row" }), _jsx(Button, { size: "small", disabled: !focus || columns <= 1, onClick: () => focus && removeCol(focus.c), children: "\u2212 Column" })] })), editing && (_jsxs("div", { className: "cms-grid__cell", children: [_jsxs("div", { className: "cms-row__label", children: ["Cell ", fields_letterAt(editing.c), editing.r + 1, rowList(editing.r) && ` · repeats for each ${index[repeatList]?.label ?? repeatList}`] }), _jsx(TextWithVariables, { multiline: true, rows: 3, value: rows[editing.r]?.cells[editing.c] ?? "", listKey: rowList(editing.r) || cols?.[editing.c]?.repeat_list || undefined, onChange: (t) => setCell(editing.r, editing.c, t) })] })), editing && !readOnly && (_jsx(CellSettings, { rows: rows, cols: cols, columns: columns, range: range ?? { r1: editing.r, r2: editing.r, c1: editing.c, c2: editing.c }, at: editing, onRows: (next) => commit({ rows: next }), onCols: (next) => commit({ cols: next }) }))] }));
    const size = `${columns} columns · ${rows.length} rows`;
    if (!wide) {
        return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "cms-grid__bar", children: [_jsx("span", { className: "cms-row__hint", children: size }), _jsx(Button, { kind: "link", size: "small", onClick: () => setWide(true), children: "Expand" })] }), editor] }));
    }
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: "cms-row__hint", children: "Editing the cells in the wide view." }), createPortal(_jsx("div", { className: "cms-grid-modal", onMouseDown: (e) => e.target === e.currentTarget && setWide(false), children: _jsxs("div", { className: "cms-grid-modal__box", role: "dialog", "aria-label": "Table cells", children: [_jsxs("div", { className: "cms-grid-modal__head", children: [_jsx("strong", { children: "Table cells" }), _jsx("span", { className: "cms-row__hint", children: size }), _jsx(Button, { kind: "primary", size: "small", onClick: () => setWide(false), children: "Done" })] }), editor] }) }), document.body)] }));
}
// Pick an uploaded image, or upload a new one (PNG, JPG or SVG up to 2 MB).
function AssetPicker({ value, onChange }) {
    const { assets = [], upload, readOnly } = useFields();
    const { Button } = fields_useUi();
    const input = useRef(null);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const pick = async (file) => {
        if (!file || !upload)
            return;
        const problem = fields_checkImageFile(file);
        if (problem)
            return setError(problem);
        setBusy(true);
        setError("");
        try {
            const asset = await upload(file);
            onChange(asset.id);
        }
        catch (e) {
            setError(e instanceof Error ? e.message : "The image could not be uploaded.");
        }
        finally {
            setBusy(false);
            if (input.current)
                input.current.value = "";
        }
    };
    return (_jsxs("div", { className: "cms-assets", children: [assets.length > 0 && (_jsx("div", { className: "cms-assets__grid", children: assets.map((a) => (_jsx("button", { type: "button", className: `cms-assets__item${a.id === value ? " is-active" : ""}`, title: `${a.name} · ${Math.round(a.bytes / 1024)} KB`, disabled: readOnly, onClick: () => onChange(a.id), children: _jsx("img", { src: a.url, alt: a.name }) }, a.id))) })), !readOnly && upload && (_jsxs(_Fragment, { children: [_jsx("input", { ref: input, type: "file", hidden: true, accept: "image/png,image/jpeg,image/svg+xml", "aria-label": "Image file", onChange: (e) => pick(e.target.files?.[0]) }), _jsx(Button, { size: "small", onClick: () => input.current?.click(), disabled: busy, children: busy ? "Uploading…" : "Upload image" })] })), _jsx("div", { className: "cms-row__hint", children: "PNG, JPG or SVG, up to 2 MB." }), error && _jsx("div", { className: "cms-row__hint cms-hint--warn", children: error })] }));
}
// The currencies offered to convert to when the host gives none (props.currencies).
const CURRENCIES = (/* unused pure expression or super */ null && (["USD", "EUR", "INR", "AED", "GBP", "SGD", "CNY", "JPY", "SAR"]));
// Format, decimals, how zero prints, case and (for amounts) converting the currency. Used by Field and table cells.
function FormatEditor({ format, options, onChange, amounts, }) {
    const { currencies = CURRENCIES } = useFields();
    const o = options ?? {};
    const set = (patch) => {
        const next = { ...o, ...patch };
        Object.keys(next).forEach((k) => next[k] === undefined && delete next[k]);
        onChange(format, Object.keys(next).length ? next : undefined);
    };
    const conv = o.convert;
    // to_key "" is the field mode before a field is chosen.
    const convMode = !conv ? "" : conv.to_key !== undefined ? "field" : conv.to ?? "";
    return (_jsxs(_Fragment, { children: [_jsx(Row, { label: "Format", children: _jsx(Select, { value: format, options: fields_VALUE_FORMATS, onChange: (f) => onChange(f, options) }) }), _jsx(Row, { label: "Decimals", children: _jsx(Seg, { value: o.decimals ?? -1, onChange: (d) => set({ decimals: d < 0 ? undefined : d }), options: [
                        { value: -1, label: "Auto" },
                        { value: 0, label: "0" },
                        { value: 1, label: "1" },
                        { value: 2, label: "2" },
                        { value: 3, label: "3" },
                    ] }) }), _jsx(Row, { label: "Zero prints as", children: _jsx(Seg, { value: o.zero ?? "show", onChange: (zero) => set({ zero: zero === "show" ? undefined : zero }), options: [
                        { value: "show", label: "0" },
                        { value: "empty", label: "Blank" },
                        { value: "dash", label: "–" },
                    ] }) }), _jsx(Row, { label: "Case", children: _jsx(Seg, { value: o.case ?? "", onChange: (c) => set({ case: (c || undefined) }), options: [
                        { value: "", label: "As is" },
                        { value: "upper", label: "UPPER" },
                        { value: "lower", label: "lower" },
                        { value: "title", label: "Title" },
                    ] }) }), _jsx(Row, { label: "Print in unit", hint: "For weights and volumes that carry their unit (e.g. KGS, CBM). A print option lets ops pick the unit when printing.", children: _jsx(Select, { value: o.unit_to_key !== undefined ? "field" : o.unit_to ?? "", options: [
                        { value: "", label: "As is" },
                        { value: "kg", label: "kg" },
                        { value: "lb", label: "lb" },
                        { value: "mt", label: "mt (tonnes)" },
                        { value: "cbm", label: "cbm" },
                        { value: "cft", label: "cft" },
                        { value: "field", label: "From a print option or field…" },
                    ], onChange: (u) => set(u === "field" ? { unit_to: undefined, unit_to_key: o.unit_to_key ?? "" } : { unit_to: (u || undefined), unit_to_key: undefined }) }) }), o.unit_to_key !== undefined && (_jsx(Row, { label: "Unit from", hint: "Its value is the unit to print in, e.g. KGS, LBS or MTS.", children: _jsx(VariableSelect, { value: o.unit_to_key, onChange: (unit_to_key) => set({ unit_to_key }) }) })), _jsx(Row, { label: "If empty, print", hint: "Printed when the value is missing, e.g. N/A or \u2013.", children: _jsx(TextInput, { value: o.empty_text ?? "", onChange: (t) => set({ empty_text: t || undefined }) }) }), _jsx(Row, { label: "Lists: print at most", hint: "For a value that is a list (e.g. container numbers). 0 = all of them.", children: _jsx(NumberInput, { value: o.list_max ?? 0, min: 0, max: 500, onChange: (n) => set({ list_max: n > 0 ? n : undefined }) }) }), (o.list_max ?? 0) > 0 && (_jsx(Row, { label: "then print", hint: "{n} is the number of items left out.", children: _jsx(TextInput, { value: o.list_more ?? fields_DEFAULT_LIST_MORE, onChange: (t) => set({ list_more: t && t !== fields_DEFAULT_LIST_MORE ? t : undefined }) }) })), _jsx(Row, { label: "Separate list items with", children: _jsx(Seg, { value: o.list_join ?? "comma", onChange: (j) => set({ list_join: j === "comma" ? undefined : j }), options: [
                        { value: "comma", label: "a, b" },
                        { value: "and", label: "a and b" },
                        { value: "slash", label: "a / b" },
                        { value: "newline", label: "New line" },
                    ] }) }), _jsx(Toggle, { checked: !!o.as_text, onChange: (as_text) => set({ as_text: as_text || undefined }), label: "Print exactly as stored (no number, date or amount format)" }), _jsx(Toggle, { checked: !!o.new_line_after, onChange: (new_line_after) => set({ new_line_after: new_line_after || undefined }), label: "Start a new line after the value" }), amounts && (_jsxs(_Fragment, { children: [_jsx(Row, { label: "Convert currency", hint: "Uses the company's exchange rates in the record. An amount with no rate prints unconverted.", children: _jsx(Select, { value: convMode, options: [
                                { value: "", label: "Don't convert" },
                                ...currencies.map((c) => ({ value: c, label: `To ${c}` })),
                                { value: "field", label: "To the currency in a field…" },
                            ], onChange: (v) => set({ convert: !v ? undefined : v === "field" ? { to_key: conv?.to_key ?? "", show_original: conv?.show_original } : { to: v, show_original: conv?.show_original } }) }) }), convMode === "field" && (_jsx(Row, { label: "Currency from", hint: "A currency field, or a print option such as Print in currency.", children: _jsx(VariableSelect, { value: conv?.to_key ?? "", onChange: (to_key) => set({ convert: { ...conv, to_key } }), filter: (v) => v.type === "currency" || v.key.startsWith(fields_OPTION_PREFIX) }) })), conv && _jsx(Toggle, { checked: !!conv.show_original, onChange: (show_original) => set({ convert: { ...conv, show_original } }), label: "Also print the original amount" })] }))] }));
}
const BORDER_PRESETS = (/* unused pure expression or super */ null && ([
    { value: "", label: "Table default" },
    { value: "all", label: "All sides", border: { top: "thin", right: "thin", bottom: "thin", left: "thin" } },
    { value: "thick", label: "All sides, thick", border: { top: "thick", right: "thick", bottom: "thick", left: "thick" } },
    { value: "none", label: "No lines", border: { top: "none", right: "none", bottom: "none", left: "none" } },
    { value: "top", label: "Top line only", border: { top: "thin", right: "none", bottom: "none", left: "none" } },
    { value: "bottom", label: "Bottom line only", border: { top: "none", right: "none", bottom: "thin", left: "none" } },
    { value: "top_bottom", label: "Top and bottom", border: { top: "thin", right: "none", bottom: "thin", left: "none" } },
    { value: "left_right", label: "Left and right", border: { top: "none", right: "thin", bottom: "none", left: "thin" } },
]));
const presetOf = (border) => !border ? "" : BORDER_PRESETS.find((b) => b.border && JSON.stringify(b.border) === JSON.stringify(border))?.value ?? "custom";
// Style for the selected cells, height for their rows, and the settings of the column the cursor is in.
function CellSettings({ rows, cols, columns, range, at, onRows, onCols, }) {
    const style = rows[at.r]?.styles?.[at.c] ?? {};
    const multi = range.r1 !== range.r2 || range.c1 !== range.c2;
    const where = multi ? `Cells ${fields_letterAt(range.c1)}${range.r1 + 1}–${fields_letterAt(range.c2)}${range.r2 + 1}` : `Cell ${fields_letterAt(at.c)}${at.r + 1}`;
    const span = fields_spanCells(rows[at.r] ?? { cells: [] }, columns).find((s) => s.c === at.c)?.span ?? 1;
    const up = (patch) => onRows(fields_styleRange(rows, range, (old) => {
        const next = { ...(old || {}), ...patch };
        Object.keys(next).forEach((k) => (next[k] === undefined || next[k] === false || next[k] === "") && delete next[k]);
        return Object.keys(next).length ? next : null;
    }));
    const col = cols?.[at.c] ?? {};
    const setCol = (patch) => {
        const next = Array.from({ length: columns }, (_, c) => cols?.[c] ?? null);
        const merged = { ...(next[at.c] || {}), ...patch };
        if (!merged.width_mm)
            delete merged.width_mm;
        if (!merged.min_width_mm)
            delete merged.min_width_mm;
        if (!merged.repeat_list)
            delete merged.repeat_list;
        if (!merged.hide_if_empty)
            delete merged.hide_if_empty;
        if (!merged.show_when?.rules?.length)
            delete merged.show_when;
        next[at.c] = Object.keys(merged).length ? merged : null;
        onCols(next);
    };
    const height = rows[at.r]?.height_mm ?? 0;
    const setHeight = (h) => onRows(rows.map((row, r) => (r >= range.r1 && r <= range.r2 ? { ...row, height_mm: h > 0 ? h : undefined } : row)));
    const preset = presetOf(style.border);
    return (_jsxs("div", { className: "cms-cellset", children: [_jsxs("div", { className: "cms-panel-sub", children: [where, " \u00B7 look"] }), _jsxs("div", { className: "cms-cellset__line", children: [_jsx(Toggle, { checked: !!style.bold, onChange: (bold) => up({ bold }), label: "Bold" }), _jsx(Toggle, { checked: !!style.italic, onChange: (italic) => up({ italic }), label: "Italic" })] }), _jsx(Row, { label: "Align", children: _jsx(Seg, { value: style.align ?? "left", onChange: (align) => up({ align: align === "left" ? undefined : align }), options: [
                        { value: "left", label: "Left" },
                        { value: "center", label: "Centre" },
                        { value: "right", label: "Right" },
                    ] }) }), _jsx(Row, { label: "Vertical", children: _jsx(Seg, { value: style.valign ?? "top", onChange: (valign) => up({ valign: valign === "top" ? undefined : valign }), options: [
                        { value: "top", label: "Top" },
                        { value: "middle", label: "Middle" },
                        { value: "bottom", label: "Bottom" },
                    ] }) }), _jsx(Row, { label: "Text size", hint: "Slide or type a size in px, or pick a preset (relative to the base text size).", children: _jsx(TextSizeRange, { size: style.size, sizePx: style.size_px, onChange: (patch) => up(patch) }) }), _jsx(Row, { label: "Text colour \u00B7 fill", children: _jsxs("div", { className: "cms-rule__line", children: [_jsx("input", { type: "color", className: "cms-color", "aria-label": "Text colour", value: style.color ?? "#111111", onChange: (e) => up({ color: e.target.value === "#111111" ? undefined : e.target.value }) }), _jsx("input", { type: "color", className: "cms-color", "aria-label": "Fill", value: style.fill ?? "#ffffff", onChange: (e) => up({ fill: e.target.value === "#ffffff" ? undefined : e.target.value }) }), (style.color || style.fill) && (_jsx("button", { type: "button", className: "cms-linkbtn", onClick: () => up({ color: undefined, fill: undefined }), children: "Clear" }))] }) }), _jsx(Row, { label: "Lines", hint: "Lines are shared with the next cell, so remove them on both cells to hide a line.", children: _jsx(Select, { value: preset, options: [...BORDER_PRESETS.map((b) => ({ value: b.value, label: b.label })), ...(preset === "custom" ? [{ value: "custom", label: "Custom" }] : [])], onChange: (v) => v !== "custom" && up({ border: BORDER_PRESETS.find((b) => b.value === v)?.border }) }) }), _jsxs("div", { className: "cms-panel-sub", children: [where, " \u00B7 values"] }), _jsx(FormatEditor, { format: style.format ?? "auto", options: style.format_options, amounts: true, onChange: (format, format_options) => up({ format: format === "auto" ? undefined : format, format_options }) }), _jsx("div", { className: "cms-panel-sub", children: range.r1 === range.r2 ? `Row ${range.r1 + 1}` : `Rows ${range.r1 + 1}–${range.r2 + 1}` }), _jsx(Row, { label: "Minimum height (px)", hint: "0 = as tall as the text.", children: _jsx(PxRange, { value: height, unit: "mm", min: 0, max: 200, label: "Minimum height", onChange: setHeight }) }), _jsxs("div", { className: "cms-panel-sub", children: ["Column ", fields_letterAt(at.c)] }), _jsx(Row, { label: "This cell spans", hint: "How many columns, starting here. Use it for titles over a group of columns or a long label row.", children: _jsx(NumberInput, { value: span, min: 1, max: columns - at.c, step: 1, onChange: (n) => onRows(rows.map((row, r) => (r === at.r ? fields_setSpan(row, columns, at.c, n) : row))) }) }), _jsx(Row, { label: "Width (px)", hint: "0 = share the space left. Set a width on any column and the relative widths are ignored.", children: _jsx(PxRange, { value: col.width_mm ?? 0, unit: "mm", min: 0, max: 400, label: "Column width", onChange: (width_mm) => setCol({ width_mm }) }) }), _jsx(Row, { label: "Repeat this column for each", hint: "Columns from data: one column per item of the list (e.g. per container type). Its cells can use the item's fields, and lookup() reads a row's value for it, e.g. {=lookup(charge.rates, rate.type, type.code, rate.amount)}.", children: _jsx(VariableSelect, { value: col.repeat_list ?? "", onChange: (repeat_list) => setCol({ repeat_list }), filter: (v) => v.type === "list", allowNone: true }) }), _jsx(Row, { label: "Minimum width (px)", hint: "0 = none. The column never prints narrower, also when columns share the width or are sized to their content.", children: _jsx(PxRange, { value: col.min_width_mm ?? 0, unit: "mm", min: 0, max: 200, label: "Minimum column width", onChange: (min_width_mm) => setCol({ min_width_mm }) }) }), _jsx(Toggle, { checked: !!col.hide_if_empty, onChange: (hide_if_empty) => setCol({ hide_if_empty }), label: "Hide this column when it is empty on every row" }), _jsx(Row, { label: "Show this column only when", hint: "For example, a print option such as Show tax details is Yes.", children: _jsx(RuleGroupEditor, { value: col.show_when, onChange: (show_when) => setCol({ show_when }), emptyText: "Always shown" }) })] }));
}
// The grid shows a cell's bold, italic, alignment and fill, so styled cells are easy to spot.
const gridCellLook = (st) => st ? { fontWeight: st.bold ? 600 : undefined, fontStyle: st.italic ? "italic" : undefined, textAlign: st.align, background: st.fill } : undefined;
function GridLine({ r, cells, styles, shown, repeat, selected, onSelect, onType, onPaste, preview, readOnly, }) {
    const [typing, setTyping] = useState(null);
    return (_jsxs(_Fragment, { children: [_jsx("span", { className: `cms-grid__rownum${repeat ? " cms-grid__rownum--repeat" : ""}`, title: repeat ? "Repeats for each item" : undefined, children: repeat === "sub" ? "↻↻" : repeat ? "↻" : r + 1 }), shown.map(({ c, span }) => {
                const text = cells[c] ?? "";
                return (_jsx("input", { className: `cms-input cms-grid__input${selected(r, c) ? " is-active" : ""}${span > 1 ? " is-spanning" : ""}`, style: { ...gridCellLook(styles?.[c]), ...(span > 1 ? { gridColumn: `span ${span}` } : {}) }, value: typing === c ? text : preview(text), title: text, onFocus: () => setTyping(c), onBlur: () => setTyping(null), readOnly: readOnly, onMouseDown: (e) => onSelect(c, e.shiftKey), onChange: (e) => onType(r, c, e.target.value), onPaste: (e) => {
                        if (readOnly)
                            return;
                        if (onPaste(r, c, e.clipboardData.getData("text/plain")))
                            e.preventDefault();
                    } }, key(r, c)));
            })] }));
}
const OPTION_TYPES = (/* unused pure expression or super */ null && ([
    { value: "yes_no", label: "On / off" },
    { value: "text", label: "Text" },
    { value: "select", label: "Pick list" },
    { value: "record_picker", label: "Record picker" },
    { value: "type_quantity", label: "Type + quantity" },
    { value: "table_input", label: "Columns ops fill in" },
    { value: "letter_head", label: "Letter head" },
    { value: "landscape", label: "Landscape" },
]));
function PrintOptionsEditor({ options, onChange, usage, }) {
    const { readOnly } = useFields();
    const { Button } = fields_useUi();
    const [open, setOpen] = useState(null);
    const set = (id, patch) => onChange(options.map((o) => (o.id === id ? { ...o, ...patch } : o)));
    useEffect(() => {
        if (open && !options.some((o) => o.id === open))
            setOpen(null);
    }, [open, options]);
    return (_jsxs("div", { className: "cms-popts", children: [_jsx("p", { className: "cms-tb-hint", children: "Questions ops answer when they print, such as the title or whether to show charges. Use them in text as fields and in \u201CShow only when\u201D." }), options.map((o) => (_jsxs("div", { className: `cms-popt${open === o.id ? " is-open" : ""}`, children: [_jsxs("button", { type: "button", className: "cms-popt__head", onClick: () => setOpen(open === o.id ? null : o.id), children: [_jsxs("span", { children: [_jsx("b", { children: o.label }), _jsx("span", { className: "cms-popt__type", children: OPTION_TYPES.find((t) => t.value === o.type)?.label })] }), _jsx("span", { className: "cms-popt__used", children: usage(o.id) ? `Used by ${usage(o.id)}` : "Not used yet" })] }), open === o.id && (_jsxs("div", { className: "cms-popt__body", children: [_jsx(Row, { label: "Question", children: _jsx(TextInput, { value: o.label, onChange: (label) => set(o.id, { label }) }) }), _jsx(Row, { label: "Type", children: _jsx(Select, { value: o.type, options: OPTION_TYPES, onChange: (type) => set(o.id, {
                                        type,
                                        default: type === "yes_no" || type === "landscape" ? false : ["text", "select", "letter_head"].includes(type) ? "" : [],
                                        columns: type === "type_quantity" ? fields_TYPE_QUANTITY : o.columns,
                                    }) }) }), o.type === "yes_no" && (_jsx(Row, { label: "Default", children: _jsx(Seg, { value: !!o.default, onChange: (v) => set(o.id, { default: v }), options: [
                                        { value: true, label: "Yes" },
                                        { value: false, label: "No" },
                                    ] }) })), o.type === "text" && (_jsxs(_Fragment, { children: [_jsx(Row, { label: "Several lines", hint: "Ops type a block such as an address; it prints with its line breaks.", children: _jsx(Seg, { value: !!o.multiline, onChange: (v) => set(o.id, { multiline: v || undefined }), options: [
                                                { value: true, label: "Yes" },
                                                { value: false, label: "No" },
                                            ] }) }), _jsx(Row, { label: "Default", children: o.multiline ? (_jsx("textarea", { className: "cms-input", rows: 3, readOnly: readOnly, value: String(o.default ?? ""), onChange: (e) => set(o.id, { default: e.target.value }) })) : (_jsx(TextInput, { value: String(o.default ?? ""), onChange: (v) => set(o.id, { default: v }) })) })] })), o.type === "select" && (_jsxs(_Fragment, { children: [_jsx(Row, { label: "Choices", hint: "Separate with commas.", children: _jsx(ListInput, { value: o.options || [], onChange: (options) => set(o.id, { options }) }) }), _jsx(Row, { label: "Default", children: _jsx(Select, { value: String(o.default ?? ""), options: [{ value: "", label: "None" }, ...(o.options || []).map((x) => ({ value: x, label: x }))], onChange: (v) => set(o.id, { default: v }) }) })] })), o.type === "record_picker" && (_jsx(Row, { label: "Items of", hint: "Ops tick which items to print; tables over this list show only those.", children: _jsx(VariableSelect, { value: o.source ?? "", filter: (v) => v.type === "list", onChange: (source) => set(o.id, { source }), placeholder: "Pick a list" }) })), o.type === "table_input" && (_jsx(Row, { label: "Columns ops fill in", hint: "Separate with commas. Use the option as a list in a Table.", children: _jsx(ListInput, { value: o.columns || [], onChange: (columns) => set(o.id, { columns }) }) })), o.type === "type_quantity" && _jsx("div", { className: "cms-row__hint", children: "Ops type a container type and quantity, e.g. a CRO before container numbers exist." }), o.type === "letter_head" && _jsx("div", { className: "cms-row__hint", children: "Ops pick a letterhead from the library; it replaces the template's header for that print." }), o.type === "landscape" && _jsx("div", { className: "cms-row__hint", children: "When on, the page prints in landscape." }), ["text", "select", "table_input", "type_quantity", "record_picker"].includes(o.type) && (_jsx(Toggle, { checked: !!o.required, onChange: (required) => set(o.id, { required }), label: "Required: Print stays blocked until it is filled" })), _jsx(Row, { label: "Group", hint: "Options with the same group are shown together when ops print.", children: _jsx(TextInput, { value: o.group ?? "", onChange: (group) => set(o.id, { group: group || undefined }) }) }), _jsx(Row, { label: "Help text", hint: "Shown next to the option when ops print.", children: _jsx(TextInput, { value: o.help ?? "", onChange: (help) => set(o.id, { help: help || undefined }) }) }), _jsx(Row, { label: "Field name", children: _jsx("code", { className: "cms-code", children: `{${fields_OPTION_PREFIX}${o.id}}` }) }), !readOnly && (_jsx(Button, { kind: "link", size: "small", danger: true, onClick: () => onChange(options.filter((x) => x.id !== o.id)), children: "Delete this option" }))] }))] }, o.id))), !readOnly && (_jsx(Button, { onClick: () => {
                    const id = `opt_${Math.random().toString(36).slice(2, 7)}`;
                    onChange([...options, { id, label: "New print option", type: "yes_no", default: false }]);
                    setOpen(id);
                }, children: "+ Add print option" }))] }));
}

;// ./src/template-builder/tableSlice.ts
function sliceRows(body, from, to) {
    const rows = body.slice(from, to).map((row, i, all) => ({
        ...row,
        cells: row.cells.map((c) => (c.rowSpan > 1 ? { ...c, rowSpan: Math.min(c.rowSpan, all.length - i) } : c)),
    }));
    const first = rows[0];
    if (first?.merged?.length) {
        const cells = [...first.cells];
        [...first.merged]
            .sort((a, b) => (a.cell.col ?? 0) - (b.cell.col ?? 0))
            .forEach(({ cell }) => {
            const col = cell.col;
            if (col !== undefined && cells.some((c) => c.col !== undefined && c.col <= col && col < c.col + (c.colSpan ?? 1)))
                return;
            const at = cells.findIndex((c) => c.col !== undefined && col !== undefined && c.col > col);
            cells.splice(at < 0 ? cells.length : at, 0, { ...cell, rowSpan: Math.min(first.mergedLeft ?? 1, rows.length) });
        });
        rows[0] = { ...first, cells };
    }
    return rows;
}

;// ./src/template-builder/table.tsx
/* unused harmony import specifier */ var table_groupHolds;
/* unused harmony import specifier */ var table_listValue;
/* unused harmony import specifier */ var table_wideChunks;











const TABLE_FORMATS = (/* unused pure expression or super */ null && ([
    { value: "fixed", label: "Fixed grid", hint: "Boxes in fixed places, like a form. A cell can span the columns to its right." },
    { value: "rows", label: "Rows", hint: "One row for each item of a list, under a header row." },
    { value: "grouped", label: "Grouped columns", hint: "Two header rows; a top cell can span the columns it groups. A top cell with an empty cell under it fills both rows." },
    { value: "subtable", label: "Sub-table", hint: "A parent row for each item, then its sub-items under it." },
    { value: "block", label: "Row with a block", hint: "Each item is a row whose cells hold several label : value lines." },
    { value: "transposed", label: "Fields as rows, items as columns", hint: "Each row is a field; each item gets its own column." },
]));
const BORDER = { none: "none", thin: "0.6pt solid #333", thick: "1.5pt solid #111" };
function cellCss(style) {
    const css = {};
    if (!style)
        return css;
    if (style.bold)
        css.fontWeight = 600;
    if (style.italic)
        css.fontStyle = "italic";
    if (style.align)
        css.textAlign = style.align;
    if (style.valign)
        css.verticalAlign = style.valign;
    const fontSize = fontSizeCss(style.size, style.size_px);
    if (fontSize)
        css.fontSize = fontSize;
    if (style.color)
        css.color = style.color;
    if (style.fill)
        css.background = style.fill;
    const b = style.border || {};
    if (b.top)
        css.borderTop = BORDER[b.top];
    if (b.right)
        css.borderRight = BORDER[b.right];
    if (b.bottom)
        css.borderBottom = BORDER[b.bottom];
    if (b.left)
        css.borderLeft = BORDER[b.left];
    return css;
}
const isRepeating = (p) => p.format !== "fixed" && !!p.repeat_list;
// Each row of a repeating table can print its place in the list as {row.no} (1, 2, 3 …).
const ROW_NO = "row.no";
const annexureDefaults = () => ({
    when: "more_than",
    max_items: 10,
    note: "As per Annexure {annexure} attached",
    heading: "Annexure {annexure}",
});
const fillAnnex = (text, letter) => (text || "").replace(/\{annexure\}/g, letter);
// Tables the pager may move to an annexure when they don't fit the page.
const annexWhenOverflowing = (p, state) => p.annexure?.when === "overflows" && state.mode === "values" && isRepeating(p);
// Whether the table goes to an annexure on this record: more items (after Only where) than allowed in place.
function annexed(p, state) {
    const a = p.annexure;
    if (!a || a.when !== "more_than" || state.mode !== "values" || !isRepeating(p))
        return false;
    const items = table_listValue(state.values[p.repeat_list]).filter((item) => table_groupHolds(state, p.only_where, item));
    return items.length > Math.max(0, a.max_items || 0);
}
// Too-wide tables: mm columns wider than the page. Returns the text scale and the columns as shares of the page, or
// null when the table fits or shrinking is off. Columns without a mm width count as 15 mm.
function shrinkPlan(p, visible, printable, basePt) {
    if (p.wide?.when_too_wide !== "shrink" || !printable || !p.grid.cols?.some((c) => (c?.width_mm ?? 0) > 0))
        return null;
    const mm = visible.map((c) => p.grid.cols?.[c]?.width_mm || 15);
    const total = mm.reduce((a, b) => a + b, 0);
    if (total <= printable)
        return null;
    const min = basePt ? Math.min(1, (p.wide.min_text_pt || 6.5) / basePt) : 0.7;
    return { scale: Math.max(printable / total, min), widths: mm.map((w) => `${(w / total) * 100}%`) };
}
// The table as it prints with this record: columns from data expanded (only with values; the canvas in "field
// names" mode shows each repeating column once, marked).
function withDataColumns(p, state) {
    if (state.mode !== "values" || p.format === "transposed" || p._col)
        return p;
    const exp = expandColumns(p.grid, p.widths, (key) => listValue(state.values[key]));
    return exp ? { ...p, grid: exp.grid, widths: exp.widths, _col: exp } : p;
}
const CARRY_LABELS = { end: "Carried forward", top: "Brought forward" };
const carryText = (label, total) => (label ? `${label}: ${total}` : total);
function tableChunks(raw, state) {
    const p = withDataColumns(raw, state);
    if (p.wide?.when_too_wide !== "split")
        return [[]];
    const { hidden } = tableRows(p, state);
    return table_wideChunks(p, Array.from({ length: p.grid.columns }, (_, c) => c).filter((c) => !hidden.has(c)), state.printable_mm);
}
// "Close up empty cells": in a row, a cell with nothing to print gives its width to the cell before it (or after
// it when it is the first), so label : value boxes don't leave holes. Rows that are empty throughout stay as they are.
function closeUp(row, state) {
    if (row.kind !== "body" && row.kind !== "header")
        return row;
    const empty = row.cells.map((c) => cellIsEmpty(state, c.text, c.scope ?? state.values, c.item));
    if (!empty.some(Boolean) || empty.every(Boolean))
        return row;
    const cells = [];
    let carry = 0;
    row.cells.forEach((c, i) => {
        if (empty[i]) {
            if (cells.length)
                cells[cells.length - 1] = { ...cells[cells.length - 1], colSpan: cells[cells.length - 1].colSpan + c.colSpan };
            else
                carry += c.colSpan;
            return;
        }
        cells.push({ ...c, colSpan: c.colSpan + carry });
        carry = 0;
    });
    return { ...row, cells };
}
// A field the user cannot see counts as filled, so a dropped row or column never tells that it is empty.
function cellIsEmpty(state, text, values, item) {
    const parts = splitTokens(text);
    if (parts.some((p) => p.kind === "formula"))
        return false;
    const literal = parts.filter((p) => p.kind === "text").map((p) => p.text).join("");
    if (literal.replace(/[\s:/,·-]/g, ""))
        return false;
    return parts.filter((p) => p.kind === "token").every((p) => {
        const key = p.key;
        return canSee(state, key) && isEmpty(lookup(values, key, item));
    });
}
function templateRow(p, r, rowKey, kind, item) {
    const row = p.grid.rows[r];
    const src = row?.cells || [];
    const th = kind === "header";
    const cells = spanCells(row || { cells: [] }, p.grid.columns).map(({ c, span }) => {
        const colItem = p._col?.items[c];
        return {
            text: src[c] ?? "",
            colSpan: span,
            rowSpan: 1,
            item: colItem ? { ...(item ?? {}), ...colItem } : item,
            th,
            col: c,
            edit: p._col ? p._col.src[c] : c,
            style: row?.styles?.[c],
        };
    });
    return { key: rowKey, cells, kind, height_mm: row?.height_mm, src: r };
}
// Grouped columns: a top header cell over one column with an empty cell under it fills both header rows.
function joinGroupedHeaders(p, header) {
    if (p.format !== "grouped" || header.length < 2)
        return header;
    const [top, second, ...rest] = header;
    const under = new Map(second.cells.map((c) => [c.col, c]));
    const joined = new Set();
    const cells = top.cells.map((c) => {
        const below = c.col !== undefined ? under.get(c.col) : undefined;
        if (c.colSpan !== 1 || !below || below.colSpan !== 1 || (below.text || "").trim())
            return c;
        joined.add(c.col);
        return { ...c, rowSpan: 2 };
    });
    return [{ ...top, cells }, { ...second, cells: second.cells.filter((c) => c.col === undefined || !joined.has(c.col)) }, ...rest];
}
function sortItems(items, key, dir) {
    if (!key)
        return items;
    const sign = dir === "desc" ? -1 : 1;
    return [...items].sort((a, b) => {
        const x = a[key];
        const y = b[key];
        if (typeof x === "number" && typeof y === "number")
            return sign * (x - y);
        return sign * String(x ?? "").localeCompare(String(y ?? ""), undefined, { numeric: true });
    });
}
// The row printed after each group, if it is a real row outside the header and the repeating rows.
function groupTotalRow(p, headerCount, from, to) {
    const r = p.group_total_row ?? -1;
    if (!p.group_by || !isRepeating(p) || p.format === "transposed")
        return null;
    return r >= headerCount && r < p.grid.rows.length && (r < from || r > to) ? r : null;
}
// Columns to drop: a column rule that fails, or a column empty on every body row (hide-if-empty, or the whole
// table's "hide empty columns").
function hiddenColumns(p, state, body) {
    const hidden = new Set();
    if (state.mode !== "values" || p.format === "transposed")
        return hidden;
    for (let c = 0; c < p.grid.columns; c++) {
        const col = p.grid.cols?.[c];
        if (col?.show_when && (col.show_when.rules || []).some((r) => r.key) && !groupHolds(state, col.show_when)) {
            hidden.add(c);
            continue;
        }
        if (!(col?.hide_if_empty || p.hide_empty_columns))
            continue;
        const covering = body
            .filter((r) => r.kind === "body")
            .map((row) => row.cells.find((cell) => cell.col !== undefined && cell.col <= c && c < cell.col + cell.colSpan))
            .filter(Boolean);
        // A cell spanning other columns keeps the column unless it is empty too.
        if (covering.length && covering.every((cell) => cellIsEmpty(state, cell.text, cell.scope ?? state.values, cell.item)))
            hidden.add(c);
    }
    // "Show at most N columns" without splitting: the columns after the first N shown are left out.
    const max = p.wide?.max_columns ?? 0;
    if (max > 0 && p.wide?.when_too_wide !== "split")
        Array.from({ length: p.grid.columns }, (_, c) => c)
            .filter((c) => !hidden.has(c))
            .slice(max)
            .forEach((c) => hidden.add(c));
    return hidden;
}
function dropColumns(row, hidden) {
    if (!hidden.size || row.kind === "group" || row.kind === "none")
        return row;
    const cells = row.cells
        .map((cell) => {
        if (cell.col === undefined)
            return cell;
        let span = 0;
        for (let c = cell.col; c < cell.col + cell.colSpan; c++)
            if (!hidden.has(c))
                span++;
        return span ? { ...cell, colSpan: span } : null;
    })
        .filter(Boolean);
    const merged = row.merged?.filter((m) => m.cell.col === undefined || !hidden.has(m.cell.col));
    return { ...row, cells, ...(merged ? { merged } : {}) };
}
// extraHidden: columns left out of this part of a too-wide table.
function tableRows(p, state, extraHidden) {
    const { mode, values, index } = state;
    // The order and the groups would tell the values of a field the user cannot see.
    const sortBy = canSee(state, p.sort_by) ? p.sort_by : "";
    const groupBy = canSee(state, p.group_by) ? p.group_by : "";
    const rows = p.grid.rows;
    const headerCount = Math.min(p.format === "grouped" ? Math.max(2, p.header_rows) : p.header_rows, rows.length);
    const header = joinGroupedHeaders(p, Array.from({ length: headerCount }, (_, r) => templateRow(p, r, `h${r}`, "header")));
    const body = [];
    const repeating = isRepeating(p);
    const from = Math.max(headerCount, Math.min(p.repeat_from, rows.length - 1));
    const to = Math.max(from, Math.min(p.repeat_to, rows.length - 1));
    const listLabel = index[p.repeat_list]?.label ?? p.repeat_list;
    const totalRow = groupTotalRow(p, headerCount, from, to);
    const subLabel = index[p.sub_list]?.label ?? p.sub_list;
    if (p.format === "transposed" && repeating) {
        const items = mode === "values"
            ? sortItems(listValue(values[p.repeat_list]).filter((item) => groupHolds(state, p.only_where, item)), sortBy, p.sort_dir).map((item, i) => ({ ...item, [ROW_NO]: i + 1 }))
            : [undefined];
        const all = rows.map((row, r) => ({
            key: `t${r}`,
            kind: r < headerCount ? "header" : "body",
            height_mm: row.height_mm,
            cells: [
                { text: row.cells[0] ?? "", colSpan: 1, rowSpan: 1, th: true, style: row.styles?.[0] },
                ...items.map((item) => ({ text: row.cells[1] ?? "", colSpan: 1, rowSpan: 1, item, th: r < headerCount, style: row.styles?.[1] })),
            ],
        }));
        if (mode === "values" && p.hide_empty_lines)
            all.forEach((row) => row.cells.forEach((cell) => (cell.text = linesWithValues(state, cell.text, values, cell.item))));
        return { header: all.filter((r) => r.kind === "header"), body: all.filter((r) => r.kind !== "header"), hidden: new Set() };
    }
    // Sub-table with the item's cells beside its sub-items: the item row and the sub-item row must be next to each
    // other and have no spans, so each cell sits in its own column.
    const beside = p.format === "subtable" &&
        !!p.parent_beside &&
        !!p.sub_list &&
        from + 1 === p.sub_row &&
        to === p.sub_row &&
        !p.grid.rows.slice(from, to + 1).some((row) => row.spans?.some((s) => s !== 1));
    const carryInSub = !!p.carry_field && !!p.sub_list && index[p.carry_field]?.listKey === p.sub_list;
    const num = (v) => (typeof v === "number" ? v : Number(v) || 0);
    // The item's carry field counts once, on its first row; a sub-item's on each sub-item row.
    const itemRows = (item, i) => {
        const rows = itemRowsRaw(item, i);
        const cf = p.carry_field;
        if (cf && !carryInSub && rows[0])
            rows[0] = { ...rows[0], carry: num(item[cf]) };
        if (rows[0])
            rows[0] = { ...rows[0], itemStart: true };
        return rows;
    };
    const subCarry = (sub) => (p.carry_field && carryInSub ? num(sub[p.carry_field]) : undefined);
    const itemRowsRaw = (item, i) => {
        const out = [];
        const subsAll = p.format === "subtable" && p.sub_list ? listValue(item[p.sub_list]) : [];
        // Empty sub-items go before the merge is built, or the merged cell would span rows that are no longer there.
        const subs = beside && mode === "values" && p.hide_empty_rows
            ? subsAll.filter((sub) => templateRow(p, p.sub_row, "", "body", { ...item, ...sub }).cells.some((c) => !cellIsEmpty(state, c.text, c.scope ?? values, c.item)))
            : subsAll;
        if (beside) {
            const parent = templateRow(p, from, `i${i}-p`, "body", item);
            if (!subs.length)
                return [{ ...parent, zebra: i % 2 === 1 }];
            const subRows = subs.map((sub, j) => ({ ...templateRow(p, p.sub_row, `i${i}-s${j}`, "body", { ...item, ...sub }), zebra: i % 2 === 1, carry: subCarry(sub) }));
            parent.cells.forEach((cell) => {
                if (cell.col === undefined || !(cell.text || "").trim())
                    return;
                subRows.forEach((sr, j) => {
                    const at = sr.cells.findIndex((c) => c.col === cell.col);
                    if (at < 0)
                        return;
                    const merged = { ...cell, rowSpan: subs.length, style: cell.style ?? sr.cells[at].style };
                    if (j === 0)
                        sr.cells[at] = merged;
                    else {
                        sr.cells.splice(at, 1);
                        sr.merged = [...(sr.merged ?? []), { cell: merged }];
                        sr.mergedLeft = subs.length - j;
                    }
                });
            });
            subRows.slice(0, -1).forEach((sr) => (sr.keepNext = true));
            return subRows;
        }
        for (let g = from; g <= to; g++) {
            if (p.format === "subtable" && g === p.sub_row && p.sub_list) {
                subs.forEach((sub, j) => out.push({ ...templateRow(p, g, `i${i}-${g}-${j}`, "body", { ...item, ...sub }), zebra: i % 2 === 1, carry: subCarry(sub) }));
                continue;
            }
            // An item's own rows stay with its first sub-item.
            out.push({ ...templateRow(p, g, `i${i}-${g}`, "body", item), zebra: i % 2 === 1, keepNext: p.format === "subtable" && g < p.sub_row && subs.length > 0 });
        }
        return out;
    };
    for (let r = headerCount; r < rows.length; r++) {
        const inGroup = repeating && r >= from && r <= to;
        if (r === totalRow) {
            if (mode === "names")
                body.push({ ...templateRow(p, r, `gt${r}`, "body"), repeat: "↻ After each group", total: true });
            continue;
        }
        if (!inGroup) {
            body.push(templateRow(p, r, `s${r}`, "body"));
            continue;
        }
        if (r !== from)
            continue;
        if (mode === "names") {
            if (p.group_by)
                body.push({ key: "gh", kind: "group", cells: [{ text: p.group_heading || `{${p.group_by}}`, colSpan: p.grid.columns, rowSpan: 1, th: false }], repeat: "↻ Group heading" });
            if (beside) {
                const parent = templateRow(p, from, "n-p", "body", undefined);
                const sub = templateRow(p, p.sub_row, "n-s", "body", undefined);
                sub.cells = sub.cells.map((c) => {
                    const pc = parent.cells.find((x) => x.col === c.col);
                    return pc && (pc.text || "").trim() ? pc : c;
                });
                body.push({ ...sub, repeat: `↻ For each ${listLabel} · each ${subLabel}` });
                continue;
            }
            for (let g = from; g <= to; g++) {
                const row = templateRow(p, g, `n${g}`, "body", undefined);
                row.repeat = g === from ? `↻ For each ${listLabel}` : p.format === "subtable" && g === p.sub_row ? `↻ For each ${subLabel}` : undefined;
                body.push(row);
            }
            continue;
        }
        let items = listValue(values[p.repeat_list]).filter((item) => groupHolds(state, p.only_where, item));
        if (p.format === "subtable" && p.sub_list && p.hide_empty_parents)
            items = items.filter((item) => listValue(item[p.sub_list]).length > 0);
        items = sortItems(items, sortBy, p.sort_dir);
        if (!items.length) {
            if (p.if_none)
                body.push({ key: "none", kind: "none", cells: [{ text: p.if_none, colSpan: p.grid.columns, rowSpan: 1, th: false }] });
            continue;
        }
        // Consecutive items with the same Group by value form one group (sort by the same field to gather them).
        const groups = [];
        items.forEach((item, i) => {
            const value = groupBy ? item[groupBy] : undefined;
            const last = groups[groups.length - 1];
            if (last && (!groupBy || last.value === value))
                last.items.push(item);
            else
                groups.push({ value, items: [item], first: i });
        });
        groups.forEach((grp, gi) => {
            if (p.group_by) {
                const text = p.group_heading ? p.group_heading : !groupBy ? (p.rules?.if_cant_see === "blank" ? "" : "Ø") : String(grp.value ?? "—");
                body.push({ key: `g${gi}`, kind: "group", keepNext: true, cells: [{ text, item: grp.items[0], colSpan: p.grid.columns, rowSpan: 1, th: false }] });
            }
            grp.items.forEach((item, k) => body.push(...itemRows({ ...item, [ROW_NO]: grp.first + k + 1 }, grp.first + k)));
            if (totalRow !== null) {
                const scope = { ...values, [p.repeat_list]: grp.items };
                const row = templateRow(p, totalRow, `gt${gi}`, "body");
                // Plain fields read the group's first item (e.g. its job number); totals add up the group's items.
                body.push({ ...row, total: true, cells: row.cells.map((c) => ({ ...c, scope, item: grp.items[0] })) });
            }
        });
    }
    if (mode === "values" && (p.hide_empty_lines || p.format === "block")) {
        body.forEach((row) => row.cells.forEach((cell) => (cell.text = linesWithValues(state, cell.text, cell.scope ?? values, cell.item))));
    }
    let shown = body;
    if (mode === "values" && p.hide_empty_rows) {
        shown = body.filter((row) => row.kind !== "body" || row.total || row.cells.some((cell) => !cellIsEmpty(state, cell.text, cell.scope ?? values, cell.item)));
    }
    const hidden = hiddenColumns(p, state, shown);
    extraHidden?.forEach((c) => hidden.add(c));
    const tidy = (r) => {
        const dropped = dropColumns(r, hidden);
        return mode === "values" && p.close_up_empty ? closeUp(dropped, state) : dropped;
    };
    return { header: header.map(tidy), body: shown.map(tidy), hidden };
}
// Column widths for the visible columns: mm where a column has one (the rest share what is left), otherwise the
// relative widths typed for the table, raised to each column's minimum width. Sized to content: only the minimums
// (a <col> width is a minimum in an auto-layout table).
function columnWidths(p, hidden, printable) {
    const n = p.grid.columns;
    const visible = Array.from({ length: n }, (_, c) => c).filter((c) => !hidden.has(c));
    const mins = visible.map((c) => p.grid.cols?.[c]?.min_width_mm || undefined);
    if (p.fit_columns)
        return mins.some(Boolean) ? mins.map((m) => (m ? `${m}mm` : undefined)) : null;
    if (p.grid.cols?.some((col) => (col?.width_mm ?? 0) > 0)) {
        const fixed = visible.map((c) => p.grid.cols?.[c]?.width_mm || 0);
        const autos = fixed.filter((w) => !w).length;
        // The columns without mm share what is left; one below its minimum gets the minimum.
        const share = printable && autos ? (printable - fixed.reduce((a, b) => a + b, 0)) / autos : 0;
        return visible.map((_, i) => (fixed[i] ? `${fixed[i]}mm` : mins[i] && share < mins[i] ? `${mins[i]}mm` : undefined));
    }
    const typed = (p.widths || "").split(",").map((w) => Number(w.trim()));
    const valid = typed.length === n && typed.every((w) => w > 0);
    if (!valid && !mins.some(Boolean))
        return null;
    const rel = visible.map((c) => (valid ? typed[c] : 1));
    const pct = printable && mins.some(Boolean) ? applyMinWidths(rel, mins, printable) : rel.map((w) => (w / rel.reduce((a, b) => a + b, 0)) * 100);
    return pct.map((w) => `${w}%`);
}
// Saved once (Enter or clicking away), so a typing session is one undo step. initial: the draft when it differs from the
// saved text (keys typed before the box opened). multiline: Enter starts a new line and Ctrl / Cmd + Enter saves.
function CellTyping({ text, initial, multiline, listKey, onDone }) {
    const canvas = (0,external_react_namespaceObject.useContext)(CanvasContext);
    const { index } = useFields();
    const [draft, setDraft] = (0,external_react_namespaceObject.useState)(initial ?? text);
    const draftRef = (0,external_react_namespaceObject.useRef)(initial ?? text);
    draftRef.current = draft;
    // Where the search was opened: at a typed "{" (brace), or from the button over the selection (at..end).
    const [pop, setPop] = (0,external_react_namespaceObject.useState)(null);
    const area = (0,external_react_namespaceObject.useRef)(null);
    (0,external_react_namespaceObject.useEffect)(() => {
        const el = area.current;
        if (el)
            el.setSelectionRange(el.value.length, el.value.length);
    }, []);
    const done = (0,external_react_namespaceObject.useRef)(false);
    const finish = (value) => {
        if (done.current)
            return;
        done.current = true;
        onDone(value === text ? null : value);
    };
    const focusAt = (caret) => setTimeout(() => {
        const el = area.current;
        if (!el)
            return;
        el.focus();
        el.setSelectionRange(caret, caret);
    });
    const finishSearch = (next) => {
        setDraft(next.text);
        setPop(null);
        focusAt(next.caret);
    };
    const pick = (key) => pop && finishSearch(insertField(draft, pop, insertKey(key, index)));
    const leave = (how) => pop && finishSearch(leaveSearch(draft, pop, how));
    const wrap = (0,external_react_namespaceObject.useRef)(null);
    const finishRef = (0,external_react_namespaceObject.useRef)(finish);
    finishRef.current = finish;
    // Clicking anywhere else saves, also where the canvas keeps focus from moving (so no blur happens).
    (0,external_react_namespaceObject.useEffect)(() => {
        const doc = wrap.current?.ownerDocument;
        if (!doc)
            return;
        const away = (e) => {
            const t = e.target;
            if (wrap.current?.contains(t) || t?.closest?.(".cms-pop--floating"))
                return;
            finishRef.current(draftRef.current);
        };
        doc.addEventListener("pointerdown", away, true);
        return () => doc.removeEventListener("pointerdown", away, true);
    }, []);
    const stop = (e) => e.stopPropagation();
    return ((0,jsx_runtime_namespaceObject.jsxs)("span", { ref: wrap, className: "cms-celledit-wrap", onClick: stop, onDoubleClick: stop, children: [(0,jsx_runtime_namespaceObject.jsx)("textarea", { ref: area, className: "cms-celledit", autoFocus: true, rows: Math.max(1, draft.split("\n").length), value: draft, onChange: (e) => {
                    const next = e.target.value;
                    const caret = e.target.selectionStart ?? next.length;
                    const brace = typedBrace(draft, next, caret, e.nativeEvent.inputType);
                    if (brace !== null)
                        setPop({ at: brace, end: brace + 1, brace: true });
                    setDraft(next);
                }, onKeyDown: (e) => {
                    e.stopPropagation();
                    if (e.key === "Escape")
                        finish(null);
                    else if (e.key === "Enter" && (multiline ? e.metaKey || e.ctrlKey : !e.shiftKey)) {
                        e.preventDefault();
                        finish(draft);
                    }
                }, 
                // While the search is open, focus is in its box: that is not "clicking away".
                onBlur: () => !pop && finish(draft) }), (0,jsx_runtime_namespaceObject.jsx)("button", { type: "button", className: "cms-celledit__btn", title: "Insert a field (or type {)", "aria-label": "Insert a field", onMouseDown: (e) => e.preventDefault(), onClick: () => {
                    if (pop)
                        return leave("keep_brace");
                    const el = area.current;
                    const at = el?.selectionStart ?? draft.length;
                    setPop({ at, end: el?.selectionEnd ?? at, brace: false });
                }, children: "{ }" }), pop && ((0,jsx_runtime_namespaceObject.jsx)(FieldPopover, { listKey: listKey, anchor: area.current, attach: canvas?.attachHandle, onPick: pick, onExit: leave, onDismiss: () => {
                    // The search lost focus to something else on the page: close it and save, as clicking away does.
                    setPop(null);
                    finish(draftRef.current);
                } }))] }));
}
function TableBlock(props) {
    const state = useRenderState();
    const p = withDataColumns(props, state);
    const canvas = (0,external_react_namespaceObject.useContext)(CanvasContext);
    const live = p.editing && !!canvas && !state.paginated;
    const focus = (0,external_react_namespaceObject.useSyncExternalStore)(cellFocus.subscribe, cellFocus.get, cellFocus.get);
    const tableRef = (0,external_react_namespaceObject.useRef)(null);
    (0,external_react_namespaceObject.useEffect)(() => (live && tableRef.current ? canvas.attach(tableRef.current) : undefined), [live, canvas]);
    // rk: the rendered row's key, so a template row repeated for each item opens one editor, not one per item.
    const [typing, setTyping] = (0,external_react_namespaceObject.useState)(null);
    const cellAt = (target) => {
        const td = target?.closest?.("[data-cell]");
        if (!td)
            return null;
        const [r, c] = (td.dataset.cell || "").split(":").map(Number);
        return { r, c, rk: td.dataset.rk };
    };
    const onCellDoubleClick = (e) => {
        const at = cellAt(e.target);
        if (at)
            setTyping(at);
    };
    const [menu, setMenu] = (0,external_react_namespaceObject.useState)(null);
    const closeMenu = (0,external_react_namespaceObject.useCallback)(() => setMenu(null), []);
    const onCellMenu = (e) => {
        const at = cellAt(e.target);
        if (!at)
            return;
        e.preventDefault();
        cellFocus.set({ tableId: p.id, r: at.r, c: at.c });
        setTimeout(() => canvas?.select(p.id), 0);
        setMenu({ x: e.clientX, y: e.clientY, r: at.r, c: at.c, span: Math.max(1, p.grid.rows[at.r]?.spans?.[at.c] || 1), columns: p.grid.columns, rows: p.grid.rows.length });
    };
    const wrapRef = (0,external_react_namespaceObject.useRef)(null);
    const onCellClick = (e) => {
        const td = e.target?.closest?.("[data-cell]");
        if (!td)
            return;
        const [r, c] = (td.dataset.cell || "").split(":").map(Number);
        cellFocus.set({ tableId: p.id, r, c });
        // After Puck's own click handling, which would otherwise leave the table unselected.
        setTimeout(() => canvas?.select(p.id), 0);
    };
    const slice = state.slices?.[p.id];
    let { header, body, hidden } = tableRows(p, state);
    // A part of a too-wide table: the columns of the other parts are left out (the repeated ones stay).
    const chunks = slice?.chunk !== undefined ? wideChunks(p, Array.from({ length: p.grid.columns }, (_, c) => c).filter((c) => !hidden.has(c)), state.printable_mm) : null;
    if (chunks && chunks.length > 1 && slice?.chunk !== undefined) {
        const keep = new Set(chunks[slice.chunk]);
        const others = new Set(Array.from({ length: p.grid.columns }, (_, c) => c).filter((c) => !keep.has(c)));
        ({ header, body, hidden } = tableRows(p, state, others));
    }
    const shownBody = slice ? sliceRows(body, slice.from, slice.to) : body;
    const shownHeader = slice && slice.continued && !p.repeat_header ? [] : header;
    const visible = Array.from({ length: p.grid.columns }, (_, c) => c).filter((c) => !hidden.has(c));
    const shrink = p.format === "transposed" ? null : shrinkPlan(p, visible, state.printable_mm, state.base_pt);
    const widths = shrink ? shrink.widths : columnWidths(p, hidden, state.printable_mm);
    const resizable = live && !p._col && !p.fit_columns && p.format !== "transposed" && hidden.size === 0 && !shrink && !(chunks && chunks.length > 1) && p.grid.columns > 1;
    const commitWidths = (px) => {
        if (p.grid.cols?.some((col) => (col?.width_mm ?? 0) > 0))
            canvas.patchProps(p.id, { grid: { ...p.grid, cols: px.map((w, i) => ({ ...(p.grid.cols?.[i] ?? {}), width_mm: Math.max(3, Math.round((w * 25.4) / 96)) })) } });
        else
            canvas.patchProps(p.id, { widths: toPercents(px).join(", ") });
    };
    // Every column repeats for a list that is empty in this record: nothing to print but "If none".
    if (p._col && p.grid.columns === 0)
        return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: p.if_none ? (0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-table__none", children: p.if_none }) : null }));
    if (slice?.annex?.role === "note")
        return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: (0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-annex-note", children: (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: fillAnnex(p.annexure?.note ?? "", slice.annex.letter) }) }) }));
    const columns = p.format === "transposed" ? (header[0] || body.find((r) => r.kind === "body"))?.cells.length ?? 1 : p.grid.columns - hidden.size;
    const colSpanAll = Math.max(1, columns);
    const cls = `cms-table cms-table--${p.borders}${p.zebra ? " cms-table--zebra" : ""}`;
    const cell = (c, i, row) => {
        const Tag = c.th ? "th" : "td";
        const css = { ...(c.th && p.header_fill ? { background: p.header_fill } : {}), ...cellCss(c.style) };
        return ((0,jsx_runtime_namespaceObject.jsxs)(Tag, { colSpan: c.colSpan > 1 ? c.colSpan : undefined, rowSpan: c.rowSpan > 1 ? c.rowSpan : undefined, style: Object.keys(css).length ? css : undefined, "data-cell": live && row.src !== undefined && c.edit !== undefined ? `${row.src}:${c.edit}` : undefined, "data-rk": live && row.src !== undefined && c.edit !== undefined ? row.key : undefined, className: live && focus?.tableId === p.id && focus.r === row.src && focus.c === c.edit ? "cms-cell--focus" : undefined, children: [row.repeat && i === 0 && (0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-table__marker", children: row.repeat }), state.mode !== "values" && row.key === "h0" && c.col !== undefined && p.grid.cols?.[c.col]?.repeat_list && ((0,jsx_runtime_namespaceObject.jsxs)("span", { className: "cms-table__marker", children: ["\u21BB Column for each ", state.index[p.grid.cols[c.col].repeat_list]?.label ?? p.grid.cols[c.col].repeat_list] })), live && typing && typing.r === row.src && typing.c === c.edit && (!typing.rk || typing.rk === row.key) && c.col === (p._col ? p._col.src.indexOf(c.edit) : c.edit) ? ((0,jsx_runtime_namespaceObject.jsx)(CellTyping
                // The saved cell's text: p.grid has the repeated columns expanded, so its indexes are not the saved ones.
                , { 
                    // The saved cell's text: p.grid has the repeated columns expanded, so its indexes are not the saved ones.
                    text: props.grid.rows[typing.r]?.cells[typing.c] ?? "", listKey: (p.repeat_list && typing.r >= p.repeat_from && typing.r <= p.repeat_to ? p.repeat_list : undefined) || props.grid.cols?.[typing.c]?.repeat_list || undefined, onDone: (text) => {
                        const at = typing;
                        setTyping(null);
                        if (text !== null && at)
                            canvas.editTable(p.id, { kind: "text", r: at.r, c: at.c, text });
                    } })) : ((0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: c.text, item: c.item, values: c.scope, mask: p.rules?.if_cant_see, format: c.style?.format, options: c.style?.format_options }))] }, i));
    };
    const height = (row) => (row.height_mm ? { height: `${row.height_mm}mm` } : undefined);
    // The running total of the carry field over the rows before row n, formatted like the field.
    const carried = (n) => {
        if (!p.carry_field || state.mode !== "values")
            return null;
        if (!canSee(state, p.carry_field))
            return p.rules?.if_cant_see === "blank" ? "" : "Ø";
        const sum = body.slice(0, n).reduce((acc, row) => acc + (row.carry ?? 0), 0);
        return formatVisible(state, Math.round(sum * 100) / 100, p.carry_field) || "0";
    };
    const tableEl = ((0,jsx_runtime_namespaceObject.jsxs)("table", { ref: tableRef, onClick: live ? onCellClick : undefined, onDoubleClick: live ? onCellDoubleClick : undefined, onContextMenu: live ? onCellMenu : undefined, className: cls, style: shrink ? { ...tableCss({ ...p, width: "full" }), fontSize: `${shrink.scale}em` } : p.fit_columns ? { ...tableCss(p), tableLayout: "auto" } : tableCss(p), children: [widths && widths.length === columns ? ((0,jsx_runtime_namespaceObject.jsx)("colgroup", { children: widths.map((w, i) => ((0,jsx_runtime_namespaceObject.jsx)("col", { style: w ? { width: w } : undefined }, i))) })) : (resizable && ((0,jsx_runtime_namespaceObject.jsx)("colgroup", { children: Array.from({ length: columns }, (_, i) => ((0,jsx_runtime_namespaceObject.jsx)("col", {}, i))) }))), shownHeader.length > 0 && ((0,jsx_runtime_namespaceObject.jsx)("thead", { children: shownHeader.map((row) => ((0,jsx_runtime_namespaceObject.jsx)("tr", { style: height(row), children: row.cells.map((c, i) => cell(c, i, row)) }, row.key))) })), (0,jsx_runtime_namespaceObject.jsx)("tbody", { children: shownBody.map((row, i) => {
                    const n = (slice?.from ?? 0) + i;
                    const keep = row.keepNext ? "1" : undefined;
                    if (row.kind === "group")
                        return ((0,jsx_runtime_namespaceObject.jsx)("tr", { className: `cms-table__group${row.repeat ? " cms-table__repeat" : ""}`, "data-row": n, "data-keep": keep, children: (0,jsx_runtime_namespaceObject.jsxs)("td", { colSpan: colSpanAll, children: [row.repeat && (0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-table__marker", children: row.repeat }), (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: row.cells[0].text, item: row.cells[0].item, mask: p.rules?.if_cant_see })] }) }, row.key));
                    if (row.kind === "none")
                        return ((0,jsx_runtime_namespaceObject.jsx)("tr", { "data-row": n, children: (0,jsx_runtime_namespaceObject.jsx)("td", { colSpan: colSpanAll, className: "cms-table__none", children: row.cells[0].text }) }, row.key));
                    const cls = [row.repeat ? "cms-table__repeat" : "", row.zebra ? "cms-table__odd" : "", row.total ? "cms-table__total" : ""].filter(Boolean).join(" ");
                    return ((0,jsx_runtime_namespaceObject.jsx)("tr", { "data-row": n, "data-keep": keep, "data-item": row.itemStart ? "1" : undefined, className: cls || undefined, style: height(row), children: row.cells.map((c, j) => cell(c, j, row)) }, row.key));
                }) })] }));
    return ((0,jsx_runtime_namespaceObject.jsxs)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: [slice?.continued && !(slice.annex?.role === "annex" && slice.annex.first) && (p.top_text || carried(slice.from) !== null) && ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-table__cont", children: [p.top_text, carried(slice.from) !== null ? carryText(p.carry_top_label ?? CARRY_LABELS.top, carried(slice.from)) : ""].filter(Boolean).join(" · ") })), slice?.annex?.role === "annex" && slice.annex.first && ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-annex-heading", children: (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: fillAnnex(p.annexure?.heading ?? "", slice.annex.letter) }) })), chunks && chunks.length > 1 && slice?.chunk !== undefined && !slice.continued && ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-table__cont cms-table__part", children: (p.wide?.part_label || "Part {part} of {parts}").replace(/\{part\}/g, String(slice.chunk + 1)).replace(/\{parts\}/g, String(chunks.length)) })), live ? ((0,jsx_runtime_namespaceObject.jsxs)("div", { ref: wrapRef, className: "cms-resizable", children: [resizable && (0,jsx_runtime_namespaceObject.jsx)(ColumnResizer, { box: wrapRef, edges: () => edgesOf(wrapRef.current, Array.from(tableRef.current?.querySelectorAll(":scope > colgroup > col") ?? [])), onCommit: commitWidths }), focus?.tableId === p.id && (0,jsx_runtime_namespaceObject.jsx)(GridLabels, { box: wrapRef, table: tableRef }), tableEl] })) : (tableEl), menu && tableRef.current && (0,jsx_runtime_namespaceObject.jsx)(CellMenu, { tableId: p.id, menu: menu, doc: tableRef.current.ownerDocument, onClose: closeMenu }), slice?.annex?.role === "in_place" && ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-annex-note", children: (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: fillAnnex(p.annexure?.note ?? "", slice.annex.letter) }) })), slice?.continues && (p.end_text || carried(slice.to) !== null) && ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-table__cont", children: [p.end_text, carried(slice.to) !== null ? carryText(p.carry_end_label ?? CARRY_LABELS.end, carried(slice.to)) : ""].filter(Boolean).join(" · ") }))] }));
}
// The table's own width and where it sits when narrower than the page.
function tableCss(p) {
    const v = p.width_value ?? 0;
    const css = {};
    if (p.width === "percent" && v > 0)
        css.width = `${Math.min(100, v)}%`;
    else if (p.width === "mm" && v > 0)
        css.width = `${v}mm`;
    else if (p.width === "auto")
        Object.assign(css, { width: "auto", tableLayout: "auto" });
    else
        return undefined;
    if (p.align === "center")
        Object.assign(css, { marginLeft: "auto", marginRight: "auto" });
    else if (p.align === "right")
        css.marginLeft = "auto";
    return css;
}
const tableDefaults = () => ({
    grid: { columns: 3, rows: [{ cells: ["Column 1", "Column 2", "Column 3"] }, { cells: ["", "", ""] }] },
    format: "fixed",
    header_rows: 1,
    repeat_list: "",
    repeat_from: 1,
    repeat_to: 1,
    sub_list: "",
    sub_row: 2,
    only_where: { match: "all", rules: [] },
    sort_by: "",
    sort_dir: "asc",
    group_by: "",
    if_none: "",
    hide_empty_lines: false,
    hide_empty_columns: false,
    repeat_header: true,
    widths: "",
    width: "full",
    width_value: 0,
    align: "left",
    borders: "all",
    zebra: false,
    header_fill: "#f2f3f5",
    end_text: "Continued on next page",
    top_text: "Continued from previous page",
    style: {},
    rules: { print_on: "once" },
});

;// ./src/template-builder/columns.ts
// Layout rows of columns (like GrapesJS's "1 Column", "2 Columns", "3 Columns", "2 Columns 3/7"): any block can be
// dropped into a column. Each palette tile is its own component type so dragging it in brings its layout; they share
// one renderer and one panel, and the layout can be changed afterwards.
const COLUMN_SLOTS = ["col1", "col2", "col3", "col4", "col5", "col6"];
const MAX_COLUMNS = COLUMN_SLOTS.length;
const COLUMN_PRESETS = [
    { value: "1", label: "1 column", widths: [1] },
    { value: "2", label: "2 columns", widths: [1, 1] },
    { value: "3", label: "3 columns", widths: [1, 1, 1] },
    { value: "4", label: "4 columns", widths: [1, 1, 1, 1] },
    { value: "5", label: "5 columns", widths: [1, 1, 1, 1, 1] },
    { value: "6", label: "6 columns", widths: [1, 1, 1, 1, 1, 1] },
    { value: "3/7", label: "2 columns (30 / 70)", widths: [3, 7] },
    { value: "7/3", label: "2 columns (70 / 30)", widths: [7, 3] },
    { value: "1/2", label: "2 columns (33 / 67)", widths: [1, 2] },
    { value: "2/1", label: "2 columns (67 / 33)", widths: [2, 1] },
];
// The palette tiles: component type → the layout it starts with and the tile's name.
const COLUMN_TYPES = {
    Columns1: { layout: "1", tile: "1 Column" },
    Columns2: { layout: "2", tile: "2 Columns" },
    Columns3: { layout: "3", tile: "3 Columns" },
    Columns37: { layout: "3/7", tile: "2 Columns 3/7" },
};
const isColumns = (type) => type in COLUMN_TYPES;
const columnsDefaults = (layout) => ({
    layout,
    widths: "",
    gap_mm: 3,
    valign: "top",
    lines: "none",
    col1: [],
    col2: [],
    col3: [],
    col4: [],
    col5: [],
    col6: [],
});
// "28, 72" → [28, 72]; null unless 1–6 positive numbers.
function parseWidths(text) {
    const parts = (text || "").split(/[,/]/).map((t) => Number(t.trim()));
    const total = parts.reduce((a, b) => a + b, 0);
    return parts.length <= MAX_COLUMNS && Number.isFinite(total) && parts.every((w) => w > 0) ? parts : null;
}
// The columns' widths in %, from the preset or the custom widths (an invalid custom value falls back to 2 equal).
function columnPercents(p) {
    const rel = p.layout === "custom" ? parseWidths(p.widths) ?? [1, 1] : COLUMN_PRESETS.find((x) => x.value === p.layout)?.widths ?? [1];
    const total = rel.reduce((a, b) => a + b, 0);
    return rel.map((w) => Math.round((w / total) * 10000) / 100);
}
// Fewer columns: the blocks of the columns that go away move to the end of the last column kept, so nothing is lost.
function keepColumns(p, count) {
    const lists = COLUMN_SLOTS.map((s) => (Array.isArray(p[s]) ? p[s] : []));
    const n = Math.max(1, Math.min(MAX_COLUMNS, count));
    const moved = lists.slice(n).flat();
    if (!moved.length)
        return {};
    const out = {};
    out[COLUMN_SLOTS[n - 1]] = [...lists[n - 1], ...moved];
    COLUMN_SLOTS.slice(n).forEach((s) => (out[s] = []));
    return out;
}
const listsOf = (p) => COLUMN_SLOTS.map((s) => (Array.isArray(p[s]) ? p[s] : []));
const round = (w) => Math.round(w * 100) / 100;
// Widths are kept as custom shares, so the other columns keep their size when one is added or removed.
function withWidths(widths, lists, styles) {
    const out = { layout: "custom", widths: widths.map(round).join(", ") };
    COLUMN_SLOTS.forEach((s, i) => (out[s] = lists[i] ?? []));
    out.col_styles = styles.slice(0, widths.length).some(Boolean) ? styles.slice(0, widths.length) : undefined;
    return out;
}
// A new, empty column at position `at` (0 = first). It takes an equal share; the others shrink in proportion.
function columns_insertColumn(p, at) {
    const widths = columnPercents(p);
    if (widths.length >= MAX_COLUMNS)
        return null;
    const i = Math.max(0, Math.min(at, widths.length));
    const share = 100 / (widths.length + 1);
    const scaled = widths.map((w) => (w * (100 - share)) / 100);
    const lists = listsOf(p).slice(0, widths.length);
    const styles = Array.from({ length: widths.length }, (_, k) => p.col_styles?.[k] ?? null);
    return withWidths([...scaled.slice(0, i), share, ...scaled.slice(i)], [...lists.slice(0, i), [], ...lists.slice(i)], [...styles.slice(0, i), null, ...styles.slice(i)]);
}
// Removes column `at`. Its blocks move to the column before it (or after it, for the first), so nothing is lost; its
// width goes to that same neighbour.
function removeColumn(p, at) {
    const widths = columnPercents(p);
    if (widths.length <= 1 || at < 0 || at >= widths.length)
        return null;
    const into = at === 0 ? 1 : at - 1;
    const lists = listsOf(p).slice(0, widths.length);
    const merged = into < at ? [...lists[into], ...lists[at]] : [...lists[at], ...lists[into]];
    const nextWidths = widths.map((w, k) => (k === into ? w + widths[at] : w));
    const styles = Array.from({ length: widths.length }, (_, k) => p.col_styles?.[k] ?? null);
    const keep = (k) => k !== at;
    return withWidths(nextWidths.filter((_, k) => keep(k)), lists.map((l, k) => (k === into ? merged : l)).filter((_, k) => keep(k)), styles.filter((_, k) => keep(k)));
}
// All columns the same width, as the matching preset when there is one.
function equalWidths(p) {
    const n = columnPercents(p).length;
    const preset = COLUMN_PRESETS.find((x) => x.widths.length === n && x.widths.every((w) => w === 1));
    return preset ? { layout: preset.value, widths: "" } : { layout: "custom", widths: Array(n).fill(1).join(", ") };
}
// One column's look; an empty look is dropped, so the column follows the row again.
function setColumnStyle(p, at, patch) {
    const n = columnPercents(p).length;
    const styles = Array.from({ length: n }, (_, k) => p.col_styles?.[k] ?? null);
    const merged = { ...(styles[at] ?? {}), ...patch };
    Object.keys(merged).forEach((k) => (merged[k] === undefined || merged[k] === "" ? delete merged[k] : undefined));
    styles[at] = Object.keys(merged).length ? merged : null;
    return { col_styles: styles.some(Boolean) ? styles : undefined };
}
// The props for a new row of columns below this one: the same widths, gap, lines and column looks, no blocks, so the
// two rows line up like rows of a table.
function rowLike(p) {
    const { col_styles, layout, widths, gap_mm, valign, lines, word_stack } = p;
    return {
        ...columnsDefaults(layout),
        widths,
        gap_mm,
        valign,
        lines,
        ...(word_stack ? { word_stack } : {}),
        ...(col_styles ? { col_styles: structuredClone(col_styles) } : {}),
    };
}

;// ./src/template-builder/config.tsx

















const COMPONENT_LABELS = {
    Header: "Header",
    Footer: "Footer",
    Table: "Table",
    Letterhead: "Letterhead",
    Badges: "Badges",
    Text: "Text",
    Field: "Field",
    Image: "Image / logo",
    Signature: "Signature",
    Stamp: "Stamp / seal",
    Watermark: "Watermark",
    MarginText: "Margin text",
    Terms: "Terms",
    Checkbox: "Checkbox",
    Qr: "QR / barcode",
    Route: "Route strip",
    PageNo: "Page no. / date",
    Divider: "Divider",
    Spacer: "Spacer",
    PageBreak: "Page break",
    ...Object.fromEntries(Object.keys(COLUMN_TYPES).map((t) => [t, "Columns"])),
};
const PINNED_TYPES = ["Stamp", "Watermark", "MarginText"];
const BAND_TYPES = ["Header", "Footer"];
const COLUMN_TYPE_NAMES = Object.keys(COLUMN_TYPES);
const letterheadDefaults = () => ({
    source: "company",
    part_id: "",
    layout: "left",
    logo: "field",
    logo_key: "",
    logo_url: "",
    logo_mm: 18,
    name: "Company name",
    address: "Address",
    tax: "",
    phone: "",
    show: { name: true, address: true, tax: true, phone: false },
    height_mm: 0,
    divider: "thin",
});
const onPage = (rules, page, total, designPage) => {
    if (designPage !== undefined && !onDesignPage(rules, designPage))
        return false;
    const on = rules?.print_on ?? "every";
    if (on === "first")
        return page === 1;
    if (on === "not_first")
        return page > 1;
    if (on === "last")
        return page === total;
    return true;
};
const rootDefaults = () => ({
    paper: "A4",
    orientation: "portrait",
    margin_mm: 12,
    base_pt: 9,
    font: "Arial",
    min_left_mm: 0,
    print_options: [],
    accent: "#1f3a5f",
    box_border: "normal",
});
const finite = (v, fallback, min, max) => {
    const n = typeof v === "number" || (typeof v === "string" && v.trim() !== "") ? Number(v) : NaN;
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const SAFE_FONT = /^[\w\s,'"-]{1,120}$/;
const has = (o, k) => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);
// The saved root is design JSON a user can edit, and its values reach CSS, so every one is checked here once.
function resolveRoot(props) {
    const base = { ...rootDefaults(), ...props };
    const d = rootDefaults();
    return {
        ...base,
        paper: has(PAPER_MM, base.paper) ? base.paper : d.paper,
        orientation: base.orientation === "landscape" ? "landscape" : "portrait",
        margin_mm: finite(base.margin_mm, d.margin_mm, 0, 100),
        base_pt: finite(base.base_pt, d.base_pt, 4, 72),
        min_left_mm: finite(base.min_left_mm, d.min_left_mm, 0, 300),
        font: typeof base.font === "string" && SAFE_FONT.test(base.font) ? base.font : base.font === "" ? "" : d.font,
        accent: typeof base.accent === "string" && SAFE_COLOR.test(base.accent.trim()) ? base.accent.trim() : d.accent,
        box_border: has(BORDER_PT, base.box_border) ? base.box_border : d.box_border,
        number_grouping: base.number_grouping === "international" ? "international" : "indian",
        print_options: Array.isArray(base.print_options) ? base.print_options : [],
        ...(base.height_mm === undefined ? {} : { height_mm: finite(base.height_mm, 0, 0, 2000) }),
    };
}
const BORDER_PT = { thin: "0.4pt", normal: "0.6pt", thick: "1pt", none: "0" };
// Page & theme values the blocks read through CSS variables, so the canvas, preview and outputs match.
function themeVars(root) {
    return { "--cms-print-accent": root.accent || "#1f3a5f", "--cms-box-border": BORDER_PT[root.box_border ?? "normal"] ?? "0.6pt" };
}
const rulesOnce = { print_on: "once" };
const used = (props) => componentVariables({ type: "", props: { ...props, id: "" } });
const editing = (p) => !!p.puck?.isEditing;
// collapse_if_next_hidden: the space only prints when the block after it prints (no gap above a hidden section).
// The list of blocks holding the block with this id: the page's content, or a column / band slot inside a block.
function siblingsOf(list, id) {
    if (list.some((c) => c?.props?.id === id))
        return list;
    for (const c of list) {
        for (const v of Object.values(c?.props ?? {})) {
            if (!Array.isArray(v) || !v.some((x) => x && typeof x === "object" && "type" in x && "props" in x))
                continue;
            const found = siblingsOf(v, id);
            if (found)
                return found;
        }
    }
    return null;
}
function SpacerBlock({ id, height_mm, collapse_if_next_hidden, rules, style, editing: isEditing }) {
    const state = useRenderState();
    const { mode, content = [] } = state;
    if (collapse_if_next_hidden && mode === "values" && !isEditing && id) {
        const list = siblingsOf(content, id) ?? [];
        const next = list[list.findIndex((c) => c.props.id === id) + 1];
        if (next) {
            const { visible, otherwise } = blockShows(state, next.props.rules, componentVariables(next));
            if (!visible && !otherwise)
                return (0,jsx_runtime_namespaceObject.jsx)(jsx_runtime_namespaceObject.Fragment, {});
        }
    }
    return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: rules, style: style, editing: isEditing, children: (0,jsx_runtime_namespaceObject.jsx)("div", { style: { height: `${height_mm}mm` } }) }));
}
// One component per palette tile ("1 Column", "2 Columns" …); they differ only in the layout they start with.
function columnsComponent(type) {
    return {
        label: "Columns",
        // A column holds any block except bands, page breaks and another row of columns.
        fields: Object.fromEntries(COLUMN_SLOTS.map((s) => [s, { type: "slot", disallow: [...BAND_TYPES, ...COLUMN_TYPE_NAMES, "PageBreak"] }])),
        defaultProps: { ...columnsDefaults(COLUMN_TYPES[type].layout), style: {}, rules: rulesOnce },
        render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(ColumnsBlock, { ...p, id: id, editing: editing({ puck }) }),
    };
}
const builderConfig = {
    root: {
        defaultProps: rootDefaults(),
        // The root only renders on the builder's canvas (preview, PDF and the server use their own page renderers).
        render: ({ children, puck: _puck, ...root }) => ((0,jsx_runtime_namespaceObject.jsx)(PageFrame, { root: root, sheets: true, children: children })),
    },
    components: {
        Table: {
            label: "Table",
            defaultProps: tableDefaults(),
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(TableBlock, { ...p, id: id, editing: editing({ puck }), usedKeys: used(p) }),
        },
        Columns1: columnsComponent("Columns1"),
        Columns2: columnsComponent("Columns2"),
        Columns3: columnsComponent("Columns3"),
        Columns37: columnsComponent("Columns37"),
        Header: {
            label: "Header",
            fields: { items: { type: "slot", disallow: BAND_TYPES } },
            defaultProps: { items: [], divider: "none", style: {}, rules: { print_on: "every" } },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(BandBlock, { kind: "header", ...p, editing: editing({ puck }) }),
        },
        Footer: {
            label: "Footer",
            fields: { items: { type: "slot", disallow: BAND_TYPES } },
            defaultProps: { items: [], divider: "none", style: {}, rules: { print_on: "every" } },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(BandBlock, { kind: "footer", ...p, editing: editing({ puck }) }),
        },
        Letterhead: {
            label: "Letterhead",
            defaultProps: { ...letterheadDefaults(), style: {}, rules: { print_on: "every" } },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(LetterheadBlock, { ...p, editing: editing({ puck }), usedKeys: used(p) }),
        },
        Badges: {
            label: "Badges",
            defaultProps: { items: [{ label: "DG cargo", when: { key: "", op: "is_true" } }], look: "pill", style: {}, rules: rulesOnce },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(BadgesBlock, { ...p, editing: editing({ puck }), usedKeys: used(p) }),
        },
        Text: {
            label: "Text",
            defaultProps: { text: "Text", hide_empty_lines: false, style: {}, rules: rulesOnce },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(TextOnCanvas, { ...p, id: id, editing: editing({ puck }), usedKeys: used(p) }),
        },
        Field: {
            label: "Field",
            defaultProps: {
                box_no: "",
                label: "Label",
                label_position: "left",
                label_rules: [],
                values: [{ key: "" }],
                join: "comma",
                format: "auto",
                if_empty: "dash",
                style: {},
                rules: rulesOnce,
            },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(FieldBlock, { ...p, editing: editing({ puck }), usedKeys: used(p) }),
        },
        Image: {
            label: "Image / logo",
            defaultProps: { source: "url", url: "", image_key: "", width_mm: 40, style: {}, rules: rulesOnce },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(ImageBlock, { ...p, editing: editing({ puck }), usedKeys: used(p) }),
        },
        Signature: {
            label: "Signature",
            defaultProps: { label: "Authorised Signatory", above: "", below: "", space_mm: 14, image_key: "", style: { align: "right" }, rules: rulesOnce },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(SignatureBlock, { ...p, editing: editing({ puck }), usedKeys: used(p) }),
        },
        Stamp: {
            label: "Stamp / seal",
            defaultProps: {
                source: "text",
                text: "APPROVED",
                url: "",
                size_mm: 28,
                right_mm: 24,
                bottom_mm: 28,
                rotate: -12,
                color: "#1a5bd6",
                style: {},
                rules: { print_on: "last" },
            },
            render: ({ puck, id, ...p }) => ((0,jsx_runtime_namespaceObject.jsx)(PinnedMarker, { label: `Stamp · ${p.right_mm} mm from right, ${p.bottom_mm} mm from bottom`, rules: p.rules, editing: editing({ puck }), usedKeys: used(p) })),
        },
        MarginText: {
            label: "Margin text",
            defaultProps: {
                text: "ORIGINAL",
                side: "left",
                direction: "up",
                position: "middle",
                offset_mm: 6,
                inset_mm: 15,
                size_pt: 8,
                bold: true,
                color: "#555555",
                style: {},
                rules: { print_on: "every" },
            },
            render: ({ puck, id, ...p }) => ((0,jsx_runtime_namespaceObject.jsx)(PinnedMarker, { label: `Margin text “${p.text}” · ${p.side}, reads ${p.direction === "up" ? "upwards" : "downwards"}, ${p.offset_mm} mm from the edge`, rules: p.rules, editing: editing({ puck }), usedKeys: used(p) })),
        },
        Watermark: {
            label: "Watermark",
            defaultProps: { text: "DRAFT", opacity: 9, size_pt: 96, rotate: -35, style: {}, rules: { print_on: "every" } },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(PinnedMarker, { label: `Watermark “${p.text}” behind every page`, rules: p.rules, editing: editing({ puck }), usedKeys: used(p) }),
        },
        Terms: {
            label: "Terms",
            defaultProps: { heading: "Terms and Conditions", source: "text", text: "", text_key: "", numbered: true, style: {}, rules: rulesOnce },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(TermsBlock, { ...p, editing: editing({ puck }), usedKeys: used(p) }),
        },
        Checkbox: {
            label: "Checkbox",
            defaultProps: { label: "Label", ticked_when: { match: "all", rules: [] }, layout: "box_first", style: {}, rules: rulesOnce },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(CheckboxBlock, { ...p, editing: editing({ puck }), usedKeys: used(p) }),
        },
        Qr: {
            label: "QR / barcode",
            defaultProps: { kind: "qr", content: "", size_mm: 22, caption: "", style: {}, rules: rulesOnce },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(QrBlock, { ...p, editing: editing({ puck }), usedKeys: used(p) }),
        },
        Route: {
            label: "Route strip",
            defaultProps: { stops_list: "", stop_text: "", date_text: "", wrap_after: 6, style: {}, rules: rulesOnce },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(RouteBlock, { ...p, editing: editing({ puck }), usedKeys: used(p) }),
        },
        PageNo: {
            label: "Page no. / date",
            defaultProps: { text: "Page {page} of {pages}", date_format: "date", style: { align: "right", size: "S" }, rules: { print_on: "every" } },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(PageNoBlock, { ...p, editing: editing({ puck }), usedKeys: used(p) }),
        },
        Divider: {
            label: "Divider",
            defaultProps: { line: "solid", thickness_pt: 0.75, style: {}, rules: rulesOnce },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(DividerBlock, { ...p, editing: editing({ puck }), usedKeys: used(p) }),
        },
        Spacer: {
            label: "Spacer",
            defaultProps: { height_mm: 5, style: {}, rules: rulesOnce },
            render: ({ puck, id, ...p }) => (0,jsx_runtime_namespaceObject.jsx)(SpacerBlock, { ...p, id: id, editing: editing({ puck }) }),
        },
        PageBreak: {
            label: "Page break",
            defaultProps: { style: {}, rules: rulesOnce },
            render: ({ puck, id }) => (editing({ puck }) ? (0,jsx_runtime_namespaceObject.jsx)(PageBreakMarker, { id: id }) : (0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-pagebreak--print" })),
        },
    },
};
// On the canvas a Page break sits at the top of the sheet it opens and names the page it starts.
function PageBreakMarker({ id }) {
    const { content = [] } = useRenderState();
    const i = content.findIndex((c) => c.type === PAGE_BREAK && c.props.id === id);
    const page = i < 0 ? null : pageNumbers(content)[i];
    return (0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-pagebreak", children: page ? `Page ${page} starts here · drop blocks below this line` : "Page break · everything after this starts on a new page" });
}
const STATIC_PUCK = { isEditing: false, metadata: {}, renderDropZone: () => null, dragRef: null };
// Renders components outside Puck (page parts, the paginated preview, Test PDF / Word).
function StaticBlock({ component }) {
    const def = builderConfig.components[component.type];
    if (!def)
        return null;
    return (0,jsx_runtime_namespaceObject.jsx)(jsx_runtime_namespaceObject.Fragment, { children: def.render({ ...component.props, puck: STATIC_PUCK, editMode: false }) });
}
function PinnedLayer({ content, page, total }) {
    const state = useRenderState();
    return ((0,jsx_runtime_namespaceObject.jsx)(jsx_runtime_namespaceObject.Fragment, { children: content
            .filter((c) => PINNED_TYPES.includes(c.type))
            .filter((c) => {
            const rules = (c.props.rules || {});
            // Pinned items are drawn outside Block, so its rule and permission checks are made here.
            if ((state.mode === "values" && !groupHolds(state, rules.show_when)) || !holds(state, rules.permission))
                return false;
            const on = rules.print_on ?? "once";
            if (on === "first" || on === "once")
                return page === 1;
            if (on === "last")
                return page === total;
            if (on === "not_first")
                return page > 1;
            return true;
        })
            .map((c) => c.type === "Stamp" ? ((0,jsx_runtime_namespaceObject.jsx)(StampVisual, { ...c.props }, c.props.id)) : c.type === "MarginText" ? ((0,jsx_runtime_namespaceObject.jsx)(MarginTextVisual, { ...c.props }, c.props.id)) : ((0,jsx_runtime_namespaceObject.jsx)(WatermarkVisual, { ...c.props }, c.props.id))) }));
}
function PartView({ id, kind }) {
    const { parts } = useRenderState();
    const part = parts[kind].find((p) => p.id === id);
    if (!part)
        return null;
    return ((0,jsx_runtime_namespaceObject.jsx)("div", { className: `cms-part cms-part--${kind}`, children: part.content.map((c) => ((0,jsx_runtime_namespaceObject.jsx)(StaticBlock, { component: c }, c.props.id))) }));
}
const DIVIDER_PT = { none: "0", thin: "0.6pt", thick: "1.6pt" };
function LetterheadBlock(p) {
    const state = useRenderState();
    const { mode, values, assets } = state;
    const partId = state.letterHead || (p.source === "library" ? p.part_id || state.parts.headers[0]?.id || "" : "");
    const divider = p.divider && p.divider !== "none" ? { borderBottom: `${DIVIDER_PT[p.divider]} solid var(--cms-print-accent)`, paddingBottom: "2mm" } : {};
    if (partId || p.source === "library")
        return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: p.style, editing: p.editing, children: partId ? (0,jsx_runtime_namespaceObject.jsx)(PartView, { id: partId, kind: "headers" }) : (0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-placeholder", children: "No letterhead in the library" }) }));
    const logoSrc = p.logo === "url" ? safeSrc(p.logo_url) : p.logo === "upload" ? assets?.[p.logo_asset_id ?? ""] ?? "" : p.logo === "field" && mode === "values" && canSee(state, p.logo_key) ? safeSrc(values[p.logo_key]) : "";
    const logo = p.logo === "none" || (!logoSrc && mode === "values") ? null : logoSrc ? ((0,jsx_runtime_namespaceObject.jsx)("img", { className: "cms-lh__logo", src: logoSrc, alt: "", style: { width: `${p.logo_mm}mm` } })) : ((0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-image__placeholder cms-lh__logo", style: { width: `${p.logo_mm}mm`, height: `${p.logo_mm * 0.6}mm` }, children: p.logo === "field" && p.logo_key ? (0,jsx_runtime_namespaceObject.jsx)(Chip, { k: p.logo_key }) : "Logo" }));
    const show = p.show || letterheadDefaults().show;
    const line = (k) => {
        const text = p[k];
        if (!show[k] || !text)
            return null;
        if (mode === "values" && /\{[^{}]+\}/.test(text) && text.match(/\{([^{}=\s]+)\}/g)?.every((t) => canSee(state, t.slice(1, -1)) && isEmpty(values[t.slice(1, -1)])))
            return null;
        return ((0,jsx_runtime_namespaceObject.jsx)("div", { className: `cms-lh__${k}`, children: (0,jsx_runtime_namespaceObject.jsx)(TokenText, { text: text }) }, k));
    };
    return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: p.style, editing: p.editing, usedKeys: p.usedKeys, children: (0,jsx_runtime_namespaceObject.jsxs)("div", { className: `cms-lh cms-lh--${p.layout}`, style: { minHeight: p.height_mm ? `${p.height_mm}mm` : undefined, ...divider }, children: [logo, (0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-lh__text", children: ["name", "address", "tax", "phone"].map(line) })] }) }));
}
function bandBorder(kind, divider) {
    if (!divider || divider === "none")
        return {};
    return kind === "header"
        ? { borderBottom: `${DIVIDER_PT[divider]} solid var(--cms-print-accent)`, paddingBottom: "1.5mm", marginBottom: "2mm" }
        : { borderTop: `${DIVIDER_PT[divider]} solid var(--cms-print-accent)`, paddingTop: "1.5mm", marginTop: "2mm" };
}
const LINE = "var(--cms-box-border, 0.6pt) solid #333";
const OWN_CELLS = ":scope > tbody > tr > td";
// A new Text block in a column of the row `rowId`, with its typing box open from the start (start: keys already typed).
function openTextIn(canvas, rowId, slot, index, start) {
    const textId = `Text-${Math.random().toString(36).slice(2, 10)}`;
    textEditing.set({ id: textId, start, row: rowId });
    canvas.insertIn(rowId, slot, index, "Text", { text: "", id: textId });
}
const within = (el, x, y) => {
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
};
// The look of one column: the row's alignment, gap and lines, then the column's own fill, padding, alignment and box.
function columnCss(p, i, count) {
    const gap = Math.max(0, p.gap_mm ?? 0);
    const own = p.col_styles?.[i] ?? {};
    const first = i === 0;
    const last = i === count - 1;
    const lineLeft = !first && (p.lines === "between" || p.lines === "all");
    const pad = own.padding_mm !== undefined ? `${Math.max(0, own.padding_mm)}mm` : undefined;
    return {
        verticalAlign: own.valign ?? p.valign ?? "top",
        paddingLeft: pad ?? (first ? (p.lines === "all" ? "1.5mm" : 0) : `${gap / 2}mm`),
        paddingRight: pad ?? (last ? (p.lines === "all" ? "1.5mm" : 0) : `${gap / 2}mm`),
        ...(pad ? { paddingTop: pad, paddingBottom: pad } : {}),
        ...(lineLeft ? { borderLeft: LINE } : {}),
        ...(own.border === "box" ? { border: LINE } : {}),
        ...(own.fill ? { background: own.fill } : {}),
    };
}
// A row of columns. One table row, so PDF and Word keep the columns side by side; each column holds blocks.
// On the canvas a column can be clicked (the palette then adds there, and the bar and panel act on it), right-clicked
// (insert / delete / widths / a row below), typed into when empty (a Text block is made), and its borders dragged.
function ColumnsBlock(p) {
    const widths = columnPercents(p);
    const canvas = (0,external_react_namespaceObject.useContext)(CanvasContext);
    const { paginated } = useRenderState();
    const wrapRef = (0,external_react_namespaceObject.useRef)(null);
    const tableRef = (0,external_react_namespaceObject.useRef)(null);
    const live = p.editing && !!canvas && !paginated && !!p.id;
    const resizable = live && widths.length > 1;
    const focus = (0,external_react_namespaceObject.useSyncExternalStore)(columnFocus.subscribe, columnFocus.get, columnFocus.get);
    const focused = live && focus && focus.id === p.id && focus.c < widths.length ? focus.c : null;
    const [menu, setMenu] = (0,external_react_namespaceObject.useState)(null);
    const closeMenu = (0,external_react_namespaceObject.useCallback)(() => setMenu(null), []);
    const count = (0,external_react_namespaceObject.useRef)(widths.length);
    count.current = widths.length;
    (0,external_react_namespaceObject.useEffect)(() => {
        const table = tableRef.current;
        const win = table?.ownerDocument.defaultView;
        if (!live || !table || !win || !canvas)
            return;
        const id = p.id;
        const cells = () => Array.from(table.querySelectorAll(OWN_CELLS));
        const columnAt = (x, y) => cells().findIndex((td) => within(td, x, y));
        const empty = (c) => !cells()[c]?.querySelector("[data-puck-component]");
        // A new Text block in an empty column, typed in at once (start: the key that was pressed, if any). Its box is
        // asked for before the block exists, so it opens as soon as the block is drawn.
        const typeInto = (c, start) => openTextIn(canvas, id, COLUMN_SLOTS[c], 0, start);
        // Puck stops pointer events before they reach the page, so they are read at the window's capture phase.
        // Presses on the bar of the selected block (it reaches over the row above), its + button, menus and the width
        // handles are not clicks on a column.
        const TOOLS = '[class*="ActionBar"], .cms-insert, .cms-cellmenu, [data-resize-index]';
        const mine = (e) => !e.target?.closest?.(TOOLS);
        const down = (e) => {
            if (!mine(e))
                return;
            const c = columnAt(e.clientX, e.clientY);
            if (c >= 0)
                columnFocus.set({ id, c });
        };
        const context = (e) => {
            const c = mine(e) ? columnAt(e.clientX, e.clientY) : -1;
            if (c < 0)
                return;
            // A table inside the column keeps its own cell menu.
            if (Array.from(cells()[c].querySelectorAll(".cms-table")).some((t) => within(t, e.clientX, e.clientY)))
                return;
            e.preventDefault();
            e.stopPropagation();
            columnFocus.set({ id, c });
            setTimeout(() => canvas.select(id), 0);
            setMenu({ x: e.clientX, y: e.clientY, c });
        };
        const dbl = (e) => {
            const c = mine(e) ? columnAt(e.clientX, e.clientY) : -1;
            if (c < 0 || !empty(c))
                return;
            e.preventDefault();
            e.stopPropagation();
            typeInto(c, "");
        };
        const key = (e) => {
            if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1)
                return;
            if (e.target?.closest?.("input, textarea, select, [contenteditable='true']"))
                return;
            // Keys pressed after the first one, while the new block's box is still opening, are added to its text.
            const opening = textEditing.get();
            if (opening && opening.row === id && !opening.open) {
                e.preventDefault();
                e.stopPropagation();
                textEditing.set({ ...opening, start: (opening.start ?? "") + e.key });
                return;
            }
            const f = columnFocus.get();
            if (f?.id !== id || f.c >= count.current || !empty(f.c))
                return;
            e.preventDefault();
            e.stopPropagation();
            typeInto(f.c, e.key);
        };
        // Keys reach the page or the builder around it, depending on where the click left the focus.
        const docs = [table.ownerDocument, win.parent && win.parent !== win ? win.parent.document : null].filter(Boolean);
        win.addEventListener("pointerdown", down, true);
        win.addEventListener("contextmenu", context, true);
        win.addEventListener("dblclick", dbl, true);
        docs.forEach((d) => d.addEventListener("keydown", key, true));
        return () => {
            win.removeEventListener("pointerdown", down, true);
            win.removeEventListener("contextmenu", context, true);
            win.removeEventListener("dblclick", dbl, true);
            docs.forEach((d) => d.removeEventListener("keydown", key, true));
        };
    }, [live, canvas, p.id]);
    const edit = (fn, next) => {
        canvas.editProps(p.id, (props) => fn(props));
        if (next !== undefined)
            columnFocus.set({ id: p.id, c: next });
        // The click on the menu leaves the page with nothing selected; the row stays selected so its bar stays.
        setTimeout(() => canvas.select(p.id), 0);
    };
    const menuItems = (c) => [
        { label: "Insert column left", run: () => edit((x) => columns_insertColumn(x, c), c), disabled: widths.length >= MAX_COLUMNS },
        { label: "Insert column right", run: () => edit((x) => columns_insertColumn(x, c + 1), c + 1), disabled: widths.length >= MAX_COLUMNS },
        { label: "Delete column", run: () => edit((x) => removeColumn(x, c), Math.max(0, c - 1)), disabled: widths.length <= 1 },
        { label: "Make columns the same width", run: () => edit(equalWidths), disabled: widths.length <= 1 },
        {
            label: "Add a row of columns below",
            run: () => {
                const type = Object.keys(COLUMN_TYPES).find((t) => COLUMN_TYPES[t].layout === p.layout) ?? "Columns2";
                canvas.insertAfter(p.id, type, rowLike(p));
            },
        },
        {
            label: "Type text in this column",
            // At the end of the column, below any blocks already there.
            run: () => openTextIn(canvas, p.id, COLUMN_SLOTS[c], Number.MAX_SAFE_INTEGER, ""),
        },
    ];
    const tableEl = ((0,jsx_runtime_namespaceObject.jsxs)("table", { ref: tableRef, className: "cms-cols__table", "data-word-stack": p.word_stack ? "1" : undefined, style: p.lines === "all" ? { border: LINE } : undefined, children: [(0,jsx_runtime_namespaceObject.jsx)("colgroup", { children: widths.map((w, i) => ((0,jsx_runtime_namespaceObject.jsx)("col", { style: { width: `${w}%` } }, i))) }), (0,jsx_runtime_namespaceObject.jsx)("tbody", { children: (0,jsx_runtime_namespaceObject.jsx)("tr", { children: widths.map((_, i) => {
                        const Items = p[COLUMN_SLOTS[i]];
                        return ((0,jsx_runtime_namespaceObject.jsx)("td", { className: `cms-cols__col${focused === i ? " cms-cols__col--focus" : ""}`, "data-cell": live ? `0:${i}` : undefined, style: columnCss(p, i, widths.length), children: typeof Items === "function" ? ((0,jsx_runtime_namespaceObject.jsx)(Items, { className: "cms-cols__zone", minEmptyHeight: 36 })) : ((Items || []).map((c) => (0,jsx_runtime_namespaceObject.jsx)(StaticBlock, { component: c }, c.props.id))) }, i));
                    }) }) })] }));
    return ((0,jsx_runtime_namespaceObject.jsx)(Block, { rules: p.rules, style: p.style, editing: p.editing, className: `cms-cols${p.editing ? " cms-cols--editing" : ""}`, children: live ? ((0,jsx_runtime_namespaceObject.jsxs)("div", { ref: wrapRef, className: "cms-resizable", children: [resizable && ((0,jsx_runtime_namespaceObject.jsx)(ColumnResizer, { box: wrapRef, edges: () => edgesOf(wrapRef.current, Array.from(tableRef.current?.querySelectorAll(OWN_CELLS) ?? [])), onCommit: (px) => canvas.patchProps(p.id, { layout: "custom", widths: toPercents(px).join(", ") }) })), focused !== null && (0,jsx_runtime_namespaceObject.jsx)(GridLabels, { box: wrapRef, table: tableRef, cells: `${OWN_CELLS}[data-cell]`, rows: false }), tableEl, menu && tableRef.current && (0,jsx_runtime_namespaceObject.jsx)(ActionMenu, { at: menu, doc: tableRef.current.ownerDocument, items: menuItems(menu.c), onClose: closeMenu })] })) : (tableEl) }));
}
// A Text block on the canvas: double-click to type in it on the page (Enter for a new line, Ctrl / Cmd + Enter or
// clicking away saves, Escape cancels). Everywhere else it is the plain Text block.
function TextOnCanvas(p) {
    const canvas = (0,external_react_namespaceObject.useContext)(CanvasContext);
    const { paginated } = useRenderState();
    const live = p.editing && !!canvas && !paginated;
    const typing = (0,external_react_namespaceObject.useSyncExternalStore)(textEditing.subscribe, textEditing.get, textEditing.get);
    const ref = (0,external_react_namespaceObject.useRef)(null);
    (0,external_react_namespaceObject.useEffect)(() => (live && ref.current ? canvas.attach(ref.current) : undefined), [live, canvas]);
    const mine = live && typing?.id === p.id ? typing : null;
    // Once the box shows, keys go to it (until then a row of columns keeps them in `start`).
    (0,external_react_namespaceObject.useEffect)(() => {
        if (mine && !mine.open)
            textEditing.set({ ...mine, open: true });
    }, [mine]);
    if (!live)
        return (0,jsx_runtime_namespaceObject.jsx)(TextBlock, { ...p });
    return ((0,jsx_runtime_namespaceObject.jsx)("div", { ref: ref, className: "cms-textlive", onClick: () => setTimeout(() => canvas.select(p.id), 0), onDoubleClick: () => textEditing.set({ id: p.id }), children: mine ? ((0,jsx_runtime_namespaceObject.jsx)(CellTyping, { text: p.text, initial: mine.start ? p.text + mine.start : undefined, multiline: true, onDone: (text) => {
                textEditing.set(null);
                if (text !== null)
                    canvas.patchProps(p.id, { text });
            } })) : ((0,jsx_runtime_namespaceObject.jsx)(TextBlock, { ...p })) }));
}
function BandBlock({ kind, items, divider, rules, style, editing: isEditing }) {
    const { page } = useRenderState();
    const which = !rules?.pages
        ? "every page"
        : rules.pages.length
            ? `page${rules.pages.length > 1 ? "s" : ""} ${rules.pages.join(", ")} only`
            : "no page";
    const label = kind === "header" ? `Header · prints at the top of ${which}` : `Footer · prints at the bottom of ${which}`;
    const Items = items;
    return ((0,jsx_runtime_namespaceObject.jsxs)(Block, { rules: rules, style: style, editing: isEditing, className: `cms-band cms-band--${kind}${isEditing ? " cms-band--editing" : ""}`, children: [isEditing && (0,jsx_runtime_namespaceObject.jsx)("span", { className: "cms-band__label", children: label }), (0,jsx_runtime_namespaceObject.jsx)("div", { style: bandBorder(kind, divider), children: typeof Items === "function" ? ((0,jsx_runtime_namespaceObject.jsx)(Items, { className: "cms-band__zone", minEmptyHeight: 40 })) : ((Items || [])
                    .filter((c) => onPage(c.props.rules, page?.number ?? 1, page?.total ?? 1, page?.design))
                    .map((c) => (0,jsx_runtime_namespaceObject.jsx)(StaticBlock, { component: c }, c.props.id))) })] }));
}
// The Header / Footer bands that print on a page, for the paginated preview and outputs.
// designPage: the user's page (pages.ts) a printed page belongs to, for bands limited to some pages.
function Bands({ content, kind, page, total, designPage }) {
    return ((0,jsx_runtime_namespaceObject.jsx)(jsx_runtime_namespaceObject.Fragment, { children: content
            .filter((c) => c.type === kind && onPage(c.props.rules, page, total, designPage))
            .map((c) => ((0,jsx_runtime_namespaceObject.jsx)(StaticBlock, { component: c }, c.props.id))) }));
}
// The canvas page. While editing it is laid out as sheets of the paper size (see canvasPages.ts), so a long design
// shows as page 1, page 2 … with Page breaks and long tables where they will print, instead of one stretched sheet.
function PageFrame({ root, children, sheets: asSheets = false }) {
    const state = useRenderState();
    const { content = [], guides } = state;
    const { width, height } = pageSize(root);
    const isPart = root.height_mm !== undefined;
    const pageRef = (0,external_react_namespaceObject.useRef)(null);
    const bodyRef = (0,external_react_namespaceObject.useRef)(null);
    const [pages, setPages] = (0,external_react_namespaceObject.useState)({ sheets: 1, bands: [], sheetPages: [1] });
    const sheets = pages.sheets;
    const live = asSheets && !isPart;
    const layout = () => {
        if (!live || !pageRef.current || !bodyRef.current)
            return;
        // Keep the sheets still while a block is dragged: Puck adds a drop preview (and keeps the dragged block's own
        // space), which would push blocks onto other sheets under the pointer. The layout runs again when the drag ends.
        if (pageRef.current.ownerDocument.querySelector("[data-puck-dragging]"))
            return;
        const types = Object.fromEntries(content.map((c) => [c.props.id, c.type]));
        const keep = new Set(content.filter((c) => c.props.style?.keep_together).map((c) => c.props.id));
        const bandPages = pageLists(content);
        const next = layoutCanvasPages({ page: pageRef.current, body: bodyRef.current, sheetHeightMm: height, marginMm: root.margin_mm, minLeftMm: root.min_left_mm, types, keepTogether: keep, bandPages });
        const key = (p) => JSON.stringify([p.sheets, p.sheetPages, p.bands.map((b) => [Math.round(b.headerMm * 10), Math.round(b.footerMm * 10)])]);
        setPages((old) => (key(old) === key(next) ? old : next));
        canvasSheets.set(next.sheets);
    };
    (0,external_react_namespaceObject.useLayoutEffect)(layout);
    const latestLayout = (0,external_react_namespaceObject.useRef)(layout);
    latestLayout.current = layout;
    (0,external_react_namespaceObject.useEffect)(() => {
        if (!live || !bodyRef.current)
            return;
        // Re-lay out when blocks change size after rendering (images loading, typing, Puck's own updates).
        let frame = 0;
        // Next frame, not inside the callback: resizing there makes the browser report a "ResizeObserver loop" error.
        const schedule = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => latestLayout.current());
        };
        const observer = new ResizeObserver(schedule);
        const body = bodyRef.current;
        // The blocks themselves, not only the drop zone: the layout stretches the zone to the last sheet, so a block added,
        // removed or grown on an earlier sheet does not change the zone's size.
        const added = new MutationObserver(() => {
            watch();
            schedule();
        });
        const watch = () => {
            observer.disconnect();
            added.disconnect();
            [body, ...Array.from(body.children)].forEach((zone) => {
                observer.observe(zone);
                added.observe(zone, { childList: true });
            });
            Array.from(body.children).forEach((zone) => Array.from(zone.children).forEach((block) => observer.observe(block)));
        };
        watch();
        // A drag starting or ending (dropped or cancelled): lay out again once it is over.
        const dragging = new MutationObserver(schedule);
        dragging.observe(body.ownerDocument.documentElement, { attributes: true, subtree: true, attributeFilter: ["data-puck-dragging"] });
        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
            added.disconnect();
            dragging.disconnect();
        };
    }, [live]);
    const sheetBg = live
        ? {
            background: `repeating-linear-gradient(to bottom, #fff 0, #fff ${height}mm, var(--cms-sheet-gap, #dfe2e8) ${height}mm, var(--cms-sheet-gap, #dfe2e8) ${height + (/* inlined export .SHEET_GAP_MM */8)}mm)`,
            boxShadow: "none",
        }
        : {};
    return ((0,jsx_runtime_namespaceObject.jsxs)("div", { ref: pageRef, className: `cms-page${live ? " cms-page--sheets" : ""}`, style: {
            ...sheetBg,
            width: `${width}mm`,
            minHeight: `${isPart ? root.height_mm : height}mm`,
            padding: isPart ? `2mm ${root.margin_mm}mm` : `${root.margin_mm}mm`,
            fontSize: `${root.base_pt}pt`,
            fontFamily: root.font || undefined,
            ...themeVars(root),
        }, children: [live &&
                Array.from({ length: sheets }, (_, i) => {
                    const top = i * (height + (/* inlined export .SHEET_GAP_MM */8));
                    const { headerMm = 0, footerMm = 0 } = pages.bands[i] || {};
                    return ((0,jsx_runtime_namespaceObject.jsxs)("div", { children: [i > 0 && headerMm > 1 && ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-sheet-reserve", style: { top: `${top + root.margin_mm}mm`, height: `${headerMm}mm`, left: `${root.margin_mm}mm`, right: `${root.margin_mm}mm` }, children: "Header prints here" })), footerMm > 1 && ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-sheet-reserve", style: { top: `${top + height - root.margin_mm - footerMm}mm`, height: `${footerMm}mm`, left: `${root.margin_mm}mm`, right: `${root.margin_mm}mm` }, children: "Footer prints here" }))] }, `r${i}`));
                }), live &&
                Array.from({ length: sheets }, (_, i) => ((0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-sheet-label", style: { top: `${i * (height + (/* inlined export .SHEET_GAP_MM */8)) + height}mm` }, children: sheetLabel(pages.sheetPages, i) }, i))), guides && (0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-guides", style: { inset: isPart ? `2mm ${root.margin_mm}mm` : `${root.margin_mm}mm` } }), !isPart && content.some((c) => c.type === "Watermark") && (0,jsx_runtime_namespaceObject.jsx)(PinnedLayer, { content: content.filter((c) => c.type === "Watermark"), page: 1, total: 1 }), (0,jsx_runtime_namespaceObject.jsx)(RenderContext.Provider, { value: { ...state, printable_mm: width - root.margin_mm * 2, base_pt: root.base_pt }, children: (0,jsx_runtime_namespaceObject.jsx)("div", { ref: bodyRef, className: "cms-page__body", children: children }) }), !isPart && content.some((c) => c.type === "Stamp" || c.type === "MarginText") && ((0,jsx_runtime_namespaceObject.jsx)(PinnedLayer, { content: content.filter((c) => c.type === "Stamp" || c.type === "MarginText"), page: 1, total: 1 }))] }));
}

;// ./src/template-builder/paginate.tsx
/* unused harmony import specifier */ var paginate_jsxs;
/* unused harmony import specifier */ var paginate_jsx;
/* unused harmony import specifier */ var paginate_useRef;
/* unused harmony import specifier */ var useLayoutEffect;
/* unused harmony import specifier */ var paginate_useEffect;
/* unused harmony import specifier */ var paginate_useState;
/* unused harmony import specifier */ var paginate_useMemo;
/* unused harmony import specifier */ var paginate_pageSize;
/* unused harmony import specifier */ var paginate_themeVars;
/* unused harmony import specifier */ var paginate_Bands;
/* unused harmony import specifier */ var paginate_StaticBlock;
/* unused harmony import specifier */ var paginate_useRenderState;
/* unused harmony import specifier */ var paginate_RenderContext;
/* unused harmony import specifier */ var paginate_tableChunks;
/* unused harmony import specifier */ var paginate_annexed;
/* unused harmony import specifier */ var paginate_annexWhenOverflowing;
/* unused harmony import specifier */ var paginate_isRepeating;
/* unused harmony import specifier */ var paginate_planPages;
/* unused harmony import specifier */ var paginate_usesPageLists;
/* unused harmony import specifier */ var paginate_pageCount;
/* unused harmony import specifier */ var paginate_cssString;








const paginate_PX_PER_MM = (/* unused pure expression or super */ null && (96 / 25.4));
const CONT_TEXT_MM = 5;
const toPagePlan = (plan) => ({
    bodyEnd: plan.bodyEnd,
    pages: plan.pages.map((page) => ({
        ...(page.designPage ? { designPage: page.designPage } : {}),
        items: page.items.map((p) => (p.slice ? { id: String(p.c.props.id), slice: p.slice } : { id: String(p.c.props.id) })),
    })),
});
// Back to blocks; items whose block is no longer in the design are left out.
function fromPagePlan(plan, content) {
    const byId = new Map(content.map((c) => [String(c.props.id), c]));
    return {
        bodyEnd: plan.bodyEnd,
        pages: plan.pages.map((page) => ({
            designPage: page.designPage,
            items: page.items.flatMap((it) => {
                const c = byId.get(it.id);
                return c ? [it.slice ? { c, slice: it.slice } : { c }] : [];
            }),
        })),
    };
}
const ANNEX_SLICE = { from: 0, to: Number.MAX_SAFE_INTEGER, continued: false, continues: false };
const printOn = (c) => (c.props.rules || {}).print_on ?? "once";
const placedByPager = (c) => PINNED_TYPES.includes(c.type) || BAND_TYPES.includes(c.type);
// An every-page block limited to some of the user's pages prints only on those.
const onDesign = (designPage) => (c) => designPage === undefined || onDesignPage((c.props.rules || {}), designPage);
// Bands can differ on the first and last page (e.g. a letterhead on page 1 only), so each case is measured.
const BAND_CASES = (/* unused pure expression or super */ null && ([
    { id: "first", page: 1, total: 2 },
    { id: "middle", page: 2, total: 3 },
    { id: "last", page: 2, total: 2 },
    { id: "single", page: 1, total: 1 },
]));
function Measure({ content, root, onMeasured, onReflow, }) {
    const ref = paginate_useRef(null);
    const state = paginate_useRenderState();
    const { width } = paginate_pageSize(root);
    const measureState = { ...state, printable_mm: width - root.margin_mm * 2, base_pt: root.base_pt };
    useLayoutEffect(() => {
        if (ref.current)
            onMeasured(ref.current);
    });
    paginate_useEffect(() => {
        const el = ref.current;
        if (!el)
            return;
        let live = true;
        const reflow = () => live && onReflow();
        const pending = Array.from(el.querySelectorAll("img")).filter((img) => !img.complete);
        pending.forEach((img) => {
            img.addEventListener("load", reflow, { once: true });
            img.addEventListener("error", reflow, { once: true });
        });
        const fonts = el.ownerDocument.fonts;
        if (fonts && fonts.status !== "loaded")
            void fonts.ready.then(reflow);
        return () => {
            live = false;
            pending.forEach((img) => {
                img.removeEventListener("load", reflow);
                img.removeEventListener("error", reflow);
            });
        };
    });
    return (paginate_jsxs("div", { ref: ref, className: "cms-measure", "aria-hidden": "true", style: { width: `${width - root.margin_mm * 2}mm`, fontSize: `${root.base_pt}pt`, fontFamily: root.font || undefined, ...paginate_themeVars(root) }, children: [BAND_CASES.map((b) => (paginate_jsxs(paginate_RenderContext.Provider, { value: { ...state, page: { number: b.page, total: b.total } }, children: [paginate_jsxs("div", { "data-m": `bands-${b.id}`, children: [paginate_jsx(paginate_Bands, { content: content, kind: "Header", page: b.page, total: b.total }), paginate_jsx(paginate_Bands, { content: content, kind: "Footer", page: b.page, total: b.total })] }), paginate_usesPageLists(content) &&
                        Array.from({ length: paginate_pageCount(content) }, (_, k) => (paginate_jsx(paginate_RenderContext.Provider, { value: { ...state, page: { number: b.page, total: b.total, design: k + 1 } }, children: paginate_jsxs("div", { "data-m": `bands-${b.id}-p${k + 1}`, children: [paginate_jsx(paginate_Bands, { content: content, kind: "Header", page: b.page, total: b.total, designPage: k + 1 }), paginate_jsx(paginate_Bands, { content: content, kind: "Footer", page: b.page, total: b.total, designPage: k + 1 })] }) }, k)))] }, b.id))), content.map((c) => {
                const tp = c.type === "Table" ? c.props : null;
                const chunks = tp ? paginate_tableChunks(tp, measureState).length : 1;
                if (tp && chunks > 1)
                    // A too-wide table that splits: each column part is measured on its own.
                    return (paginate_jsx("div", { children: Array.from({ length: chunks }, (_, k) => (paginate_jsx("div", { "data-m": `${c.props.id}#${k}`, children: paginate_jsx(Item, { placed: { c, slice: { ...ANNEX_SLICE, chunk: k } } }) }, k))) }, c.props.id));
                if (!tp || !(paginate_annexed(tp, state) || paginate_annexWhenOverflowing(tp, state)))
                    return (paginate_jsx("div", { "data-m": c.props.id, children: paginate_jsx(paginate_StaticBlock, { component: c }) }, c.props.id));
                // A table that may go to an annexure: as it prints in place, as the annexure, and as the note.
                return (paginate_jsxs("div", { children: [paginate_jsx("div", { "data-m": c.props.id, children: paginate_jsx(paginate_StaticBlock, { component: c }) }), paginate_jsx("div", { "data-m": `${c.props.id}:annex`, children: paginate_jsx(Item, { placed: { c, slice: { ...ANNEX_SLICE, annex: { letter: "A", role: "annex", first: true } } } }) }), paginate_jsx("div", { "data-m": `${c.props.id}:note`, children: paginate_jsx(Item, { placed: { c, slice: { ...ANNEX_SLICE, annex: { letter: "A", role: "note" } } } }) })] }, c.props.id));
            })] }));
}
// Reads the measuring box: block heights, the rows of each table, and how many column parts a too-wide table has.
function domMeasures(el) {
    const box = (key) => el.querySelector(`[data-m="${paginate_cssString(key)}"]`);
    return {
        height: (key) => box(key)?.getBoundingClientRect().height ?? 0,
        parts: (id) => el.querySelectorAll(`[data-m^="${paginate_cssString(id)}#"]`).length,
        table: (key) => {
            const b = box(key);
            if (!b)
                return null;
            const rows = Array.from(b.querySelectorAll("tbody > tr[data-row]")).map((r) => ({
                h: r.getBoundingClientRect().height,
                item: r.dataset.item === "1",
                keep: r.dataset.keep === "1",
                group: r.classList.contains("cms-table__group"),
            }));
            return { head: b.querySelector("thead")?.getBoundingClientRect().height ?? 0, rows };
        },
    };
}
function makePlan(el, content, root, state) {
    const { height } = paginate_pageSize(root);
    const flow = content.filter((c) => !placedByPager(c));
    const blocks = flow.map((c) => {
        const tp = c.type === "Table" ? c.props : null;
        return {
            id: String(c.props.id),
            type: c.type,
            printOn: printOn(c),
            ...((c.props.rules || {}).pages ? { pages: (c.props.rules || {}).pages } : {}),
            ...(tp
                ? {
                    table: {
                        annexed: paginate_annexed(tp, state),
                        annexWhenOverflowing: paginate_annexWhenOverflowing(tp, state),
                        keepFirst: tp.annexure?.keep_first,
                        maxItems: tp.annexure?.max_items,
                        maxFirstPage: tp.max_first_page,
                        keepTogether: tp.style?.keep_together,
                        repeatHeader: tp.repeat_header,
                        repeating: paginate_isRepeating(tp),
                        keepRows: tp.keep_rows,
                    },
                }
                : {}),
        };
    });
    const plan = paginate_planPages({
        usable: (height - root.margin_mm * 2) * paginate_PX_PER_MM,
        minLeft: (root.min_left_mm || 0) * paginate_PX_PER_MM,
        contText: CONT_TEXT_MM * paginate_PX_PER_MM,
        blocks,
        pagedBands: paginate_usesPageLists(content),
    }, domMeasures(el));
    return {
        bodyEnd: plan.bodyEnd,
        pages: plan.pages.map((p) => ({
            designPage: p.designPage,
            items: p.items.map((it) => (it.slice ? { c: flow[it.index], slice: it.slice } : { c: flow[it.index] })),
        })),
    };
}
function Item({ placed }) {
    const state = useRenderState();
    if (!placed.slice)
        return (0,jsx_runtime_namespaceObject.jsx)(StaticBlock, { component: placed.c });
    return ((0,jsx_runtime_namespaceObject.jsx)(RenderContext.Provider, { value: { ...state, slices: { ...state.slices, [placed.c.props.id]: placed.slice } }, children: (0,jsx_runtime_namespaceObject.jsx)(StaticBlock, { component: placed.c }) }));
}
const PICTURE_WAIT_MS = 10000;
function PagedView({ content, root, onReady, onPlan, requestId = 0, }) {
    const state = paginate_useRenderState();
    const [plan, setPlan] = paginate_useState(null);
    // Bumped when images or fonts in the measuring box finish loading: their sizes change the plan.
    const [reflows, setReflows] = paginate_useState(0);
    const signature = paginate_useMemo(() => JSON.stringify(content) + JSON.stringify(root) + reflows, [content, root, reflows]);
    const measured = paginate_useRef("");
    const stateRef = paginate_useRef(state);
    if (stateRef.current !== state) {
        stateRef.current = state;
        measured.current = "";
    }
    const onMeasured = (el) => {
        if (measured.current === signature)
            return;
        measured.current = signature;
        const next = makePlan(el, content, root, stateRef.current);
        setPlan(next);
        onPlan?.(toPagePlan(next));
    };
    const pagesRef = paginate_useRef(null);
    const latestOnReady = paginate_useRef(onReady);
    latestOnReady.current = onReady;
    const waiting = paginate_useRef(null);
    useLayoutEffect(() => {
        const ready = () => pagesRef.current && latestOnReady.current?.(pagesRef.current);
        if (!plan || !pagesRef.current || !onReady)
            return;
        if (measureSettled(pagesRef.current)) {
            ready();
            return;
        }
        // A plan made while pictures or fonts are still loading is not handed out: their loading plans the pages again,
        // and this runs once more with that plan. A picture that never answers holds a request up only this long.
        if (waiting.current?.id !== requestId)
            waiting.current = { id: requestId, until: Date.now() + PICTURE_WAIT_MS };
        const timer = setTimeout(ready, Math.max(0, waiting.current.until - Date.now()));
        return () => clearTimeout(timer);
    }, [plan, requestId]);
    const { width } = paginate_pageSize(root);
    return (paginate_jsxs("div", { className: "cms-pages", ref: pagesRef, children: [paginate_jsx(paginate_RenderContext.Provider, { value: { ...state, paginated: true, page: { number: 1, total: 1 }, printable_mm: width - root.margin_mm * 2, base_pt: root.base_pt }, children: paginate_jsx(Measure, { content: content, root: root, onMeasured: onMeasured, onReflow: () => setReflows((n) => n + 1) }) }), plan && paginate_jsx(PlanPages, { content: content, root: root, plan: plan })] }));
}
// True when the measuring box has no picture still loading and the page's fonts are loaded.
function measureSettled(el) {
    const box = el.querySelector(".cms-measure");
    if (box && Array.from(box.querySelectorAll("img")).some((img) => !img.complete))
        return false;
    const fonts = el.ownerDocument.fonts;
    return !fonts || fonts.status === "loaded";
}
// The pages of a plan: bands, "every page" blocks and the planned items of each page.
function PlanPages({ content, root, plan }) {
    const state = useRenderState();
    const { width, height } = pageSize(root);
    const every = content.filter((c) => printOn(c) === "every" && !placedByPager(c));
    const notFirst = content.filter((c) => printOn(c) === "not_first" && !placedByPager(c));
    const last = content.filter((c) => printOn(c) === "last" && !placedByPager(c));
    const total = plan.pages.length;
    return ((0,jsx_runtime_namespaceObject.jsx)(jsx_runtime_namespaceObject.Fragment, { children: plan.pages.map((page, i) => ((0,jsx_runtime_namespaceObject.jsx)(RenderContext.Provider, { value: { ...state, paginated: true, page: { number: i + 1, total, design: page.designPage }, printable_mm: width - root.margin_mm * 2, base_pt: root.base_pt }, children: (0,jsx_runtime_namespaceObject.jsxs)("div", { className: "cms-page cms-page--paged", style: { width: `${width}mm`, height: `${height}mm`, padding: `${root.margin_mm}mm`, fontSize: `${root.base_pt}pt`, fontFamily: root.font || undefined, ...themeVars(root) }, children: [(0,jsx_runtime_namespaceObject.jsx)(PinnedLayer, { content: content.filter((c) => c.type === "Watermark"), page: i + 1, total: total }), (0,jsx_runtime_namespaceObject.jsx)(Bands, { content: content, kind: "Header", page: i + 1, total: total, designPage: page.designPage }), every.filter(onDesign(page.designPage)).map((c) => ((0,jsx_runtime_namespaceObject.jsx)(StaticBlock, { component: c }, c.props.id))), i > 0 &&
                        notFirst.filter(onDesign(page.designPage)).map((c) => ((0,jsx_runtime_namespaceObject.jsx)(StaticBlock, { component: c }, c.props.id))), (0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-page__body", children: page.items.map((placed, j) => ((0,jsx_runtime_namespaceObject.jsx)(Item, { placed: placed }, `${placed.c.props.id}-${j}`))) }), i === (plan.bodyEnd ?? total - 1) &&
                        last.map((c) => ((0,jsx_runtime_namespaceObject.jsx)(StaticBlock, { component: c }, c.props.id))), (0,jsx_runtime_namespaceObject.jsx)("div", { className: "cms-page__foot", children: (0,jsx_runtime_namespaceObject.jsx)(Bands, { content: content, kind: "Footer", page: i + 1, total: total, designPage: page.designPage }) }), (0,jsx_runtime_namespaceObject.jsx)(PinnedLayer, { content: content.filter((c) => c.type === "Stamp" || c.type === "MarginText"), page: i + 1, total: total })] }) }, i))) }));
}

;// ./src/template-builder/server.ts
// Renders a design with a record's values to printable HTML with the builder's own blocks, without a DOM. The print page
// (printPage.tsx) uses it in Chrome; the tests use its Node build, which is not part of the package's exports.
// Node has no layout, so the pages flow (Chrome breaks them) unless `plan`, the pages a browser measured, is passed.










const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function defaultCss() {
    try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const fs = (external_fs_namespaceFn());
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const path = (external_path_namespaceFn());
        return fs.readFileSync(path.join(__dirname, "style.css"), "utf8");
    }
    catch {
        return "";
    }
}
// Old saved designs with merged cells are converted first.
function migrateDesign(design) {
    return { ...design, content: normalizeDesign(design.content) };
}
function renderHtml(design, values, options = {}) {
    assertRenderable(design);
    const data = cleanDesign(migrateDesign(design).content);
    const root = resolveRoot(data.root?.props);
    const content = (data.content || []);
    const index = buildIndex(options.variables ?? [], [], root.print_options);
    const opts = { ...optionDefaults(root.print_options), ...options.printOptions };
    // Print options as option.<id>; a record picker prints only the items picked, as in the builder's preview.
    const withOptions = applyPrintOptions(values, root.print_options ?? [], opts);
    const { width, height } = pageSize(root);
    const state = {
        mode: "values",
        values: withOptions,
        index,
        invalid: [],
        user: options.user,
        parts: options.pageParts ? cleanDesign(options.pageParts) : EMPTY_PARTS,
        assets: assetMap(options.assets),
        content,
        page: { number: 1, total: 1 },
        printable_mm: width - root.margin_mm * 2,
        base_pt: root.base_pt,
        grouping: root.number_grouping,
    };
    const printOn = (c) => (c.props.rules || {}).print_on ?? "once";
    const flow = content.filter((c) => !BAND_TYPES.includes(c.type) && !PINNED_TYPES.includes(c.type));
    // "Every page" and "page 2 onwards" blocks print once here; "last page" blocks print at the end.
    const body = flow.filter((c) => printOn(c) !== "last" && printOn(c) !== "not_first");
    const last = flow.filter((c) => printOn(c) === "last");
    const page = (0,external_react_namespaceObject.createElement)("div", {
        className: "cms-page cms-page--server",
        style: { width: `${width - root.margin_mm * 2}mm`, position: "relative", fontSize: `${root.base_pt}pt`, fontFamily: root.font || undefined, ...themeVars(root) },
    }, (0,external_react_namespaceObject.createElement)(PinnedLayer, { content: content.filter((c) => PINNED_TYPES.includes(c.type)), page: 1, total: 1 }), (0,external_react_namespaceObject.createElement)(Bands, { content, kind: "Header", page: 1, total: 1 }), (0,external_react_namespaceObject.createElement)("div", { className: "cms-page__body" }, ...body.map((c) => (0,external_react_namespaceObject.createElement)(StaticBlock, { key: c.props.id, component: c }))), ...last.map((c) => (0,external_react_namespaceObject.createElement)(StaticBlock, { key: c.props.id, component: c })), (0,external_react_namespaceObject.createElement)("div", { className: "cms-page__foot" }, (0,external_react_namespaceObject.createElement)(Bands, { content, kind: "Footer", page: 1, total: 1 })));
    const planned = options.plan?.pages?.length ? fromPagePlan(options.plan, content) : null;
    const tree = planned
        ? (0,external_react_namespaceObject.createElement)("div", { className: "cms-pages cms-pages--server" }, (0,external_react_namespaceObject.createElement)(PlanPages, { content, root, plan: planned }))
        : (0,external_react_namespaceObject.createElement)(external_react_namespaceObject.Fragment, null, page);
    // The page setup travels with the markup (a data attribute, not a script) for the Word script (docx-page.js).
    const setup = JSON.stringify({ paper: root.paper, orientation: root.orientation, margin_mm: root.margin_mm, font: root.font, base_pt: root.base_pt });
    const markup = (0,server_namespaceObject.renderToStaticMarkup)((0,external_react_namespaceObject.createElement)("div", { className: "cms-doc", "data-cms-page": setup }, (0,external_react_namespaceObject.createElement)(RenderContext.Provider, { value: state }, tree)));
    if (options.fragment)
        return markup;
    const css = options.css ?? defaultCss();
    const pageCss = planned
        ? `@page{size:${width}mm ${height}mm;margin:0}` +
            `html,body{margin:0;padding:0}.cms-pages--server{display:block;padding:0;gap:0;background:none}` +
            `.cms-pages--server>.cms-page{box-shadow:none;margin:0;break-after:page;overflow:hidden;box-sizing:border-box}` +
            `.cms-pages--server>.cms-page:last-child{break-after:auto}`
        : `@page{size:${width}mm ${height}mm;margin:${root.margin_mm}mm}` +
            `html,body{margin:0;padding:0}.cms-page--server{box-shadow:none;margin:0;padding:0;min-height:0}` +
            `thead{display:table-header-group}tr{break-inside:avoid}`;
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(options.title ?? "Document")}</title><style>${css}\n${pageCss}</style></head><body>${markup}</body></html>`;
}
// The rest is for the tests, which run against the built file (server.cjs).


const COMPONENT_TYPES = Object.keys(builderConfig.components);
function componentDefaults(type) {
    const c = builderConfig.components[type];
    return JSON.parse(JSON.stringify(c?.defaultProps ?? {}));
}

})();

module.exports = __webpack_exports__;
/******/ })()
;