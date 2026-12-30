const Menu = require('../models/menu.model');
const axios = require('axios');
const pdfParse = require('pdf-parse');

// @desc    Get all menu items
exports.getMenuItems = async (req, res) => {
    try {
        const menuItems = await Menu.find();
        res.status(200).json(menuItems);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching menu items', error: error.message });
    }
};

exports.createMenuItem = async (req, res) => {
    try {
        const newItem = new Menu(req.body);
        const savedItem = await newItem.save();
        res.status(201).json(savedItem);
    } catch (error) {
        res.status(400).json({ message: 'Error creating menu item', error: error.message });
    }
};

exports.updateMenuItem = async (req, res) => {
    try {
        const updatedItem = await Menu.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
        if (!updatedItem) return res.status(404).json({ message: 'Menu item not found' });
        res.status(200).json(updatedItem);
    } catch (error) {
        res.status(400).json({ message: 'Error updating menu item', error: error.message });
    }
};

exports.deleteMenuItem = async (req, res) => {
    try {
        const deletedItem = await Menu.findByIdAndDelete(req.params.id);
        if (!deletedItem) return res.status(404).json({ message: 'Menu item not found' });
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ message: 'Error deleting menu item', error: error.message });
    }
};

// --- ENHANCED PDF EXTRACTION WITH MULTI-STRATEGY APPROACH ---
// @desc    Extract menu items from PDF using text extraction + OCR fallback
// @route   POST /api/menu/upload-pdf
exports.uploadMenuPdf = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'No PDF file uploaded.' });
        }

        console.log('📄 PDF Upload Started - File size:', req.file.size, 'bytes');

        let extractedText = '';
        let extractionMethod = '';

        // STRATEGY 1: Try text-based extraction first (faster and more accurate for text PDFs)
        try {
            console.log('🔍 Attempting text-based extraction...');
            const pdfData = await pdfParse(req.file.buffer);
            extractedText = pdfData.text;

            if (extractedText && extractedText.trim().length > 50) {
                extractionMethod = 'text-based';
                console.log('✅ Text extraction successful -', extractedText.length, 'characters');
            } else {
                throw new Error('Insufficient text extracted');
            }
        } catch (textError) {
            console.log('⚠️ Text extraction failed:', textError.message);
            console.log('🔄 Falling back to OCR...');

            // STRATEGY 2: Fallback to OCR for image-based/scanned PDFs
            try {
                const base64Pdf = `data:application/pdf;base64,${req.file.buffer.toString('base64')}`;
                const API_KEY = process.env.OCR_API_KEY || 'helloworld';

                const response = await axios.post('https://api.ocr.space/parse/image', {
                    apikey: API_KEY,
                    base64Image: base64Pdf,
                    language: 'eng',
                    isOverlayRequired: false,
                    detectOrientation: true,
                    scale: true,
                    OCREngine: 2
                }, {
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
                });

                if (response.data.IsErroredOnProcessing) {
                    throw new Error(response.data.ErrorMessage[0]);
                }

                if (!response.data.ParsedResults || response.data.ParsedResults.length === 0) {
                    throw new Error('No text could be extracted from PDF');
                }

                extractedText = response.data.ParsedResults.map(page => page.ParsedText).join('\n');
                extractionMethod = 'OCR';
                console.log('✅ OCR extraction successful -', extractedText.length, 'characters');
            } catch (ocrError) {
                console.error('❌ OCR extraction failed:', ocrError.message);
                return res.status(400).json({
                    message: 'Failed to extract text from PDF. Please ensure the PDF contains readable text or images.',
                    error: ocrError.message
                });
            }
        }

        // Parse the extracted text
        console.log('🔍 Parsing extracted text...');
        const menuItems = parseMenuText(extractedText);

        if (menuItems.length === 0) {
            console.log('📋 Raw text preview:', extractedText.substring(0, 500));
            return res.status(400).json({
                message: 'No menu items could be identified. Please check if the PDF follows a standard menu format (Item Name ... Price).',
                extractedTextPreview: extractedText.substring(0, 500)
            });
        }

        // Save to database
        await Menu.insertMany(menuItems);

        res.status(200).json({
            message: `Success! Extracted ${menuItems.length} items using ${extractionMethod} extraction.`,
            count: menuItems.length,
            method: extractionMethod,
            items: menuItems
        });

    } catch (error) {
        console.error('❌ Upload Error:', error);
        res.status(500).json({ message: 'Server error processing PDF', error: error.message });
    }
};

// Enhanced parsing function with multiple regex patterns
function parseMenuText(text) {
    const lines = text.split(/\r?\n/).map(line => line.trim()).filter(line => line);
    const menuItems = [];
    let currentCategory = 'other'; // Default to 'other' instead of forcing a specific category

    // Enhanced category detection with fuzzy matching (OPTIONAL - won't block items)
    const categoryKeywords = {
        'appetizer': ['appetizer', 'starters', 'starter', 'appetiser', 'snacks', 'small plates'],
        'main-course': ['main course', 'mains', 'entrees', 'entree', 'main dishes', 'curry', 'rice', 'biryani', 'pasta', 'noodles'],
        'dessert': ['dessert', 'sweets', 'sweet', 'pudding', 'ice cream', 'cake'],
        'beverage': ['beverage', 'drinks', 'drink', 'coffee', 'tea', 'juice', 'smoothie', 'shake', 'soda', 'water'],
        'other': ['other', 'miscellaneous', 'misc', 'special']
    };

    for (const line of lines) {
        const lowerLine = line.toLowerCase();

        // Check for category headers (OPTIONAL - items will be added regardless)
        let categoryFound = false;
        for (const [category, keywords] of Object.entries(categoryKeywords)) {
            if (keywords.some(keyword => lowerLine.includes(keyword))) {
                currentCategory = category;
                categoryFound = true;
                break;
            }
        }
        if (categoryFound) continue;

        // Multiple regex patterns for different menu formats
        const patterns = [
            // Pattern 1: Name ... Price (with dots/spaces)
            /^(.+?)[\s\.]{2,}(?:(?:Rs\.?|₹|INR|USD|\$)\s*)?([\d,]+(?:\.\d{1,2})?)(?:\s*\/?\-?)?$/i,

            // Pattern 2: Name Price (space separated)
            /^(.+?)\s+(?:(?:Rs\.?|₹|INR|USD|\$)\s*)?([\d,]+(?:\.\d{1,2})?)$/i,

            // Pattern 3: Name - Price (dash separated)
            /^(.+?)\s*[-–—]\s*(?:(?:Rs\.?|₹|INR|USD|\$)\s*)?([\d,]+(?:\.\d{1,2})?)$/i,

            // Pattern 4: Name (Price) (parentheses)
            /^(.+?)\s*\((?:(?:Rs\.?|₹|INR|USD|\$)\s*)?([\d,]+(?:\.\d{1,2})?)\)$/i,

            // Pattern 5: Price at start: $25 Item Name
            /^(?:(?:Rs\.?|₹|INR|USD|\$)\s*)?([\d,]+(?:\.\d{1,2})?)\s+(.+)$/i
        ];

        for (const pattern of patterns) {
            const match = line.match(pattern);

            if (match) {
                let name, priceStr;

                // Handle different pattern groups
                if (pattern === patterns[4]) {
                    // Price first pattern
                    priceStr = match[1];
                    name = match[2];
                } else {
                    name = match[1];
                    priceStr = match[2];
                }

                // Clean and validate
                name = name.trim().replace(/[\.\_\-]+$/, '').replace(/\s+/g, ' ');
                const price = parseFloat(priceStr.replace(/,/g, ''));

                // Validation - RELAXED to allow more items
                if (name.length > 2 &&
                    name.length < 100 &&
                    !isNaN(price) &&
                    price > 0 &&
                    price < 50000 && // Increased limit
                    /[a-zA-Z]/.test(name)) {

                    // Check for duplicates
                    const isDuplicate = menuItems.some(item =>
                        item.name.toLowerCase() === name.toLowerCase()
                    );

                    if (!isDuplicate) {
                        menuItems.push({
                            name: name,
                            price: price,
                            category: currentCategory, // Will be 'other' if no category detected
                            available: true,
                            imageUrl: ''
                        });
                    }
                    break; // Found a match, move to next line
                }
            }
        }
    }

    return menuItems;
    return menuItems;
}

// --- BATCH IMAGE GENERATION ---
// @desc    Auto-generate images for items without them
// @route   POST /api/menu/batch-generate-images
exports.batchGenerateImages = async (req, res) => {
    const fs = require('fs');
    const path = require('path');

    try {
        const { forceRegenerate } = req.body;

        let query = {
            $or: [
                { imageUrl: { $exists: false } },
                { imageUrl: '' },
                { imageUrl: null },
                { imageUrl: { $regex: /placehold/i } }, // Match placeholder URLs
                { imageUrl: { $regex: /placeholder/i } } // Match any placeholder pattern
            ]
        };
        if (forceRegenerate) {
            query = {}; // Process ALL items
        }

        const itemsToProcess = await Menu.find(query);

        if (itemsToProcess.length === 0) {
            return res.status(200).json({ message: 'No items found requiring image generation.', count: 0 });
        }

        // Ensure upload directory exists
        const uploadDir = path.join(__dirname, '../uploads/menu-images');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }

        let processedCount = 0;
        const total = itemsToProcess.length;

        // Process in background (dont wait for full completion to respond to client if it's too long, 
        // but for now let's wait as user expects feedback and list is likely small < 100)
        // If list is large, we should use a job queue. For < 50 items, this is fine.

        console.log(`🚀 Starting batch image generation for ${total} items...`);

        for (const item of itemsToProcess) {
            try {
                // Use Pexels API to search for EXACT food images
                let imageUrl;

                // Check if Pexels API key is available
                if (process.env.PEXELS_API_KEY) {
                    try {
                        // Search Pexels for exact food image
                        const searchQuery = encodeURIComponent(item.name + ' food');
                        const pexelsResponse = await axios({
                            url: `https://api.pexels.com/v1/search?query=${searchQuery}&per_page=1`,
                            method: 'GET',
                            headers: {
                                'Authorization': process.env.PEXELS_API_KEY
                            },
                            timeout: 10000
                        });

                        if (pexelsResponse.data.photos && pexelsResponse.data.photos.length > 0) {
                            // Use the first search result (best match)
                            imageUrl = pexelsResponse.data.photos[0].src.large;
                            console.log(`✅ Found Pexels image for: ${item.name}`);
                        } else {
                            // No results, use fallback
                            imageUrl = 'https://images.pexels.com/photos/1640777/pexels-photo-1640777.jpeg?auto=compress&cs=tinysrgb&w=800';
                            console.log(`⚠️ No Pexels results for: ${item.name}, using fallback`);
                        }
                    } catch (pexelsError) {
                        console.error(`❌ Pexels API error for ${item.name}:`, pexelsError.message);
                        // Fallback to default image
                        imageUrl = 'https://images.pexels.com/photos/1640777/pexels-photo-1640777.jpeg?auto=compress&cs=tinysrgb&w=800';
                    }
                } else {
                    // No API key - use fallback
                    console.warn('⚠️ PEXELS_API_KEY not found in .env - using fallback images');
                    imageUrl = 'https://images.pexels.com/photos/1640777/pexels-photo-1640777.jpeg?auto=compress&cs=tinysrgb&w=800';
                }

                console.log(`📥 Downloading image for: ${item.name}`);

                const response = await axios({
                    url: imageUrl,
                    method: 'GET',
                    responseType: 'arraybuffer',
                    timeout: 30000,
                    maxRedirects: 5
                });

                const filename = `menu-${item._id}-${Date.now()}.jpg`;
                const filePath = path.join(uploadDir, filename);

                fs.writeFileSync(filePath, response.data);

                if (!fs.existsSync(filePath) || fs.statSync(filePath).size === 0) {
                    throw new Error('Downloaded file is empty');
                }

                // Update DB
                // We serve static files from /uploads, so URL is /uploads/menu-images/filename
                // Note: server.js serves 'uploads' at '/uploads'
                // My path structure: server/uploads/menu-images -> client/public/uploads OR server static 
                // server.js has: app.use('/uploads', express.static('uploads'));
                // So if I save to server/uploads/menu-images, it is accessible at /uploads/menu-images/...

                // However, I need to make sure I save it in 'uploads' relative to root.
                // server.js is in 'server/'. uploads is likely 'server/uploads'.

                item.imageUrl = `http://localhost:3001/uploads/menu-images/${filename}`;
                await item.save();

                processedCount++;
                console.log(`✅ Generated image for: ${item.name}`);

                // Rate limit delay
                await new Promise(resolve => setTimeout(resolve, 800));

            } catch (error) {
                console.error(`❌ Failed to generate image for ${item.name}:`, error.message);
            }
        }

        res.status(200).json({
            message: `Successfully generated ${processedCount} images out of ${total}.`,
            count: processedCount
        });

    } catch (error) {
        console.error('Batch Generation Error:', error);
        res.status(500).json({ message: 'Server error during batch generation', error: error.message });
    }
};