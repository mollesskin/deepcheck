# DeepCheck - Deepfake Detection Platform

DeepCheck is a web-based deepfake detection prototype designed to analyze uploaded images and identify whether they are likely to be real or AI-generated.

The project combines a multilingual web interface, a FastAPI backend, and a machine-learning image classification component.

## Project Goal

The main goal of DeepCheck is to provide a simple and accessible interface for checking suspicious images.

The prototype focuses on the following workflow:

```text
User
  ↓
Upload Image
  ↓
Frontend Validation
  ↓
FastAPI Backend
  ↓
ML Image Classification
  ↓
Prediction
  ↓
REAL / AI + Confidence
  ↓
Result Display
```

The current project is an experimental prototype. The machine-learning component is being developed and evaluated iteratively.

## Main Features

| Check | What it does | Limits |
|---|---|---|
| Video call | Records the shared call tab, warns during the talk (browser notification, small window, sound), then writes a summary with times, quotes and advice | Computer only (Chrome, Edge). The picture check can miss a swapped face. Speech is recognised by the browser: Chrome sends the sound to Google |
| Exam, interview | Same recording for an online exam or a job interview: marks a frozen picture, a covered camera, an abrupt change and AI-looking frames, keeps snapshots next to the person's photo | Does not recognise people by face, a teacher or recruiter compares the snapshots |
| Photo | Three detectors vote, the majority decides, every vote is shown. A heat map shows which areas influenced the answer | JPG or PNG up to 10 MB |
| Video | 10 frames of a clip are cut in the browser and checked | Finds generated footage, can miss a swapped face |
| Website | Up to 8 pictures of a page by its link | Pictures only |
| Chrome extension | `Alt+Shift+D` labels photos and videos on the open page and builds a report with heat maps. `Alt+Shift+R` records the call in the tab with warnings on top and a summary | Checks what is visible on the screen, needs a running DeepCheck server. Install: open `chrome://extensions`, turn on Developer mode, load the `extension` folder |

The first 3 checks are free, then a plan is offered. This is a preview of the pricing: the counter lives
in the browser, payments are not connected, and "test mode" removes the limit.

The site also shows planned prices and works in English, Russian and Kazakh.
Accuracy has not been measured on a large labelled set yet: see `ml/evaluate_ensemble.py`.

## Technology Stack

### Frontend

- HTML5
- CSS3
- JavaScript
- Responsive UI
- Multilingual interface

### Backend

- Python
- FastAPI
- Uvicorn
- Pillow
- Python Multipart

### Machine Learning

- PyTorch
- Torchvision
- Hugging Face Transformers
- Image classification
- Custom training pipeline

### Project Management

- Git
- GitHub
- YouTrack

## Project Structure

```text
deepfake-detection-platform/
│
├── backend/
│   └── main.py
│
├── frontend/
│   ├── index.html
│   ├── script.js
│   ├── style.css
│   └── assets/
│
├── extension/          Chrome extension
│
├── ml/
│   ├── experiment_01.md
│   ├── model.py
│   └── train.py
│
├── docs/
│   ├── architecture.md
│   ├── dataset-and-training.md
│   ├── existing-system-comparison.md
│   ├── literature-review.md
│   ├── project-management-and-risks.md
│   ├── project-proposal.md
│   ├── requirements.md
│   ├── team-contributions.md
│   ├── technology-comparison.md
│   ├── testing.md
│   └── verification-and-evaluation-plan.md
│
├── diagrams/
│   ├── system_architecture.png
│   └── application_flow.png
│
├── screenshots/
│   ├── homepage.png
│   ├── how_it_works.png
│   ├── about.png
│   ├── upload.png
│   └── ai_result.png
│
├── tests/
│   └── test-cases.md
│
├── README.md
└── .gitignore
```

## System Architecture

The system consists of three main components.

```text
┌───────────────────────┐
│       FRONTEND        │
│     HTML / CSS / JS   │
└───────────┬───────────┘
            │
            │ HTTP Request
            ↓
┌───────────────────────┐
│       BACKEND         │
│       FastAPI         │
└───────────┬───────────┘
            │
            │ Image
            ↓
┌───────────────────────┐
│     ML COMPONENT      │
│   Image Classifier    │
└───────────┬───────────┘
            │
            ↓
       REAL / AI
       + Confidence
```

More detailed architectural information is available in:

`docs/architecture.md`

## Application Flow

```text
1. User selects an image
          ↓
2. Frontend validates the file
          ↓
3. Image is uploaded to the API
          ↓
4. Backend validates and reads the image
          ↓
5. ML model performs inference
          ↓
6. Backend determines the prediction
          ↓
7. API returns the result
          ↓
8. Frontend displays the result
```

## Running

One command installs everything and starts the site together with the API:

```bash
bash start.sh
```

The site opens in the browser by itself, on port 8000 or the next free one. On Windows run `start.bat`
and open http://127.0.0.1:8000. Python 3.10 or newer is required.
The first start downloads the packages and four models (about 2-3 GB), later starts take under a minute.

The backend serves the pages from `frontend/`, so no second server is needed. If the pages are opened
from a development server on port 5173 or 5500, they use the API on port 8000.

| Address | Purpose |
|---|---|
| `POST /predict` | one image, form field `image` |
| `POST /predict-frames` | up to 12 frames of a video or a call, form field `frames` |
| `POST /scan-url` | `{"url": "https://..."}` |
| `POST /analyze-talk` | `{"text": "..."}` |

To put the site online see `docs/deploy.md`.

## Machine Learning

The `ml/` directory contains the experimental machine-learning implementation.

```text
ml/
├── model.py
├── train.py
└── experiment_01.md
```

`model.py` contains the model architecture.

`train.py` contains the training and validation pipeline.

`experiment_01.md` documents the initial experiment.

The project is designed to support a dedicated training and evaluation pipeline using real and AI-generated images.

The planned workflow is:

```text
Dataset
   ↓
Image Preparation
   ↓
Train / Validation / Test Split
   ↓
Model Training
   ↓
Validation
   ↓
Evaluation
   ↓
Model Checkpoint
   ↓
Backend Integration
```

The custom dataset and final model evaluation are still part of the ongoing development process. Therefore, final accuracy and other performance metrics are not presented in this README until they are measured using a defined evaluation procedure.

## Testing

The project includes functional and integration testing.

Main test areas include:

- Valid JPG upload
- Valid PNG upload
- Unsupported file formats
- Corrupted images
- Empty upload
- REAL image analysis
- AI-generated image analysis
- Confidence display
- Backend unavailable state
- Repeated uploads
- ML inference errors

Automatic tests of the conversation analyser:

```bash
venv/bin/python -m unittest discover tests
```

Test documentation:

```text
tests/test-cases.md
docs/testing.md
```

The complete application flow is tested as:

```text
Frontend
   ↓
Upload
   ↓
Backend API
   ↓
ML Inference
   ↓
Prediction
   ↓
Frontend Result
```

## Documentation

The repository contains additional project documentation:

| Document | Description |
|---|---|
| `architecture.md` | System architecture and component interaction |
| `dataset-and-training.md` | Dataset preparation and ML training process |
| `existing-system-comparison.md` | Comparison with existing solutions |
| `literature-review.md` | Research and literature review |
| `project-management-and-risks.md` | Project management and risks |
| `project-proposal.md` | Project proposal and objectives |
| `requirements.md` | Functional and non-functional requirements |
| `team-contributions.md` | Team roles and contributions |
| `technology-comparison.md` | Technology selection and comparison |
| `testing.md` | Testing strategy and results |
| `verification-and-evaluation-plan.md` | Verification and evaluation methodology |

## Project Management

The project is managed using YouTrack.

The main workflow is:

```text
Backlog
   ↓
Develop
   ↓
Review
   ↓
Test
   ↓
Staging
   ↓
Done
```

Current project tasks cover:

- Frontend upload interface
- Image validation
- Result presentation
- Prediction API
- Dataset preparation
- Model training
- ML/backend integration
- Frontend/backend integration
- Application testing
- Project documentation

## Team

### Nariman Nurai - SE-2410

Role: Frontend Developer

Main responsibilities:

- Web interface
- Image upload interface
- Validation states
- Result presentation
- Frontend/backend integration
- UI testing and screenshots

GitHub: `nuraikaan`

### Omar Moldir - SE-2426

Role: Machine Learning Developer

Main responsibilities:

- Dataset preparation
- ML model development
- Training experiments
- Model evaluation
- ML documentation

GitHub: `mollesskin`

### Talgatova Ayaulym - SE-2427

Role: Backend Developer

Main responsibilities:

- FastAPI backend
- Image upload API
- Backend validation
- ML integration
- API testing

GitHub: `Tayalov`

## Current Development Status

The prototype currently provides the main application architecture:

```text
Frontend
   ↓
FastAPI
   ↓
ML Inference
   ↓
Prediction
   ↓
Frontend Result
```

The frontend, backend API and initial ML integration have been implemented.

The machine-learning pipeline is being developed separately so that the project can later use a properly trained and evaluated project-specific model.

Current limitations include:

- The ML dataset still needs to be prepared in the local project environment.
- The custom training pipeline requires a completed training run.
- Final model metrics have not yet been established.
- Deepfake detection is probabilistic and may produce incorrect predictions.
- Image-only detection cannot guarantee that an image is authentic.

## Future Improvements

Planned improvements include:

1. Prepare and finalize the training dataset.
2. Train the project-specific detection model.
3. Evaluate the model on a separate test set.
4. Calculate accuracy, precision, recall and F1-score.
5. Analyze false-positive and false-negative cases.
6. Integrate the evaluated model into the FastAPI backend.
7. Improve robustness to different image sources and compression levels.
8. Add a model for face swaps in calls and a voice clone check.
9. Improve model explainability.
10. Deploy the application to a production environment.

## Pictures

- The mascot (a fluffy blue chick, one lens of its glasses is a magnifier) was drawn for DeepCheck: `frontend/assets/mascot.webp`.
- People in the examples: photos by Vitaly Gariev and Detail .co from [Unsplash](https://unsplash.com/license), free for commercial use.
  The people shown have no connection to DeepCheck, the situations are made up.
