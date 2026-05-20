import { useState, useRef, useEffect, useCallback } from 'react';

export const useBlockchainOperation = ({ steps, operationLabel }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [error, setError] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isLongRunning, setIsLongRunning] = useState(false);

  const timerRef = useRef(null);
  const stepTimer1Ref = useRef(null);
  const stepTimer2Ref = useRef(null);
  const isMounted = useRef(true);

  const cleanupTimers = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (stepTimer1Ref.current) clearTimeout(stepTimer1Ref.current);
    if (stepTimer2Ref.current) clearTimeout(stepTimer2Ref.current);
  }, []);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      cleanupTimers();
    };
  }, [cleanupTimers]);

  const execute = async (fn) => {
    setIsLoading(true);
    setCurrentStep(0);
    setError(null);
    setElapsedSeconds(0);
    setIsLongRunning(false);

    timerRef.current = setInterval(() => {
      if (isMounted.current) {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          if (next > 30) setIsLongRunning(true);
          return next;
        });
      }
    }, 1000);

    stepTimer1Ref.current = setTimeout(() => {
      if (isMounted.current) setCurrentStep(1);
    }, 1500);

    stepTimer2Ref.current = setTimeout(() => {
      if (isMounted.current) setCurrentStep(2);
    }, 4000);

    try {
      const result = await fn();
      return result;
    } catch (err) {
      const msg = err.message || 'An error occurred during the blockchain operation';
      if (isMounted.current) setError(msg);
      throw err;
    } finally {
      cleanupTimers();
      if (isMounted.current) setIsLoading(false);
    }
  };

  return {
    execute,
    isLoading,
    currentStep,
    steps,
    operationLabel,
    error,
    elapsedSeconds,
    isLongRunning
  };
};
