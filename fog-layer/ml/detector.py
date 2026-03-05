import numpy as np
from sklearn.ensemble import IsolationForest

class AnomalyDetector:
    def __init__(self):
        # Initialize Isolation Forest
        self.clf = IsolationForest(n_estimators=100, contamination=0.01, random_state=42)
        
        # Generate dummy "normal" training data (Heart Rate 60-100)
        # Reshape to (1000, 1) as expected by sklearn
        normal_data = np.random.randint(60, 101, size=(1000, 1))
        
        # Fit the model
        self.clf.fit(normal_data)
        print("🤖 ML: Isolation Forest trained on synthetic normal data.")

    def predict(self, value):
        """
        Returns True if anomaly, False if normal.
        IsolationForest.predict returns -1 for anomaly, 1 for normal.
        """
        prediction = self.clf.predict([[value]])
        return prediction[0] == -1
