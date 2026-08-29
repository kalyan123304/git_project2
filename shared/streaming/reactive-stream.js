/**
 * NEXUSDIST - Reactive Streams Specification with Backpressure
 * Implements Publisher, Subscriber, Subscription, and Processor
 * providing pull-based flow control to prevent consumer buffer overflow.
 */

'use strict';

class Subscription {
  constructor(subscriber, onDemand, onCancel) {
    this.subscriber = subscriber;
    this.onDemand = onDemand;
    this.onCancel = onCancel;
    this.cancelled = false;
  }

  request(n) {
    if (this.cancelled) return;
    if (typeof n !== 'number' || n <= 0) {
      this.subscriber.onError(new Error('Rule 3.9: Request demand must be > 0'));
      return;
    }
    this.onDemand(n);
  }

  cancel() {
    if (this.cancelled) return;
    this.cancelled = true;
    if (typeof this.onCancel === 'function') {
      this.onCancel();
    }
  }
}

class Publisher {
  constructor(producerFn) {
    this.producerFn = producerFn;
  }

  subscribe(subscriber) {
    if (!subscriber || typeof subscriber.onNext !== 'function') {
      throw new Error('Subscriber must implement onNext(item)');
    }

    let outstandingDemand = 0;
    let isTerminated = false;

    const subscription = new Subscription(
      subscriber,
      (demand) => {
        outstandingDemand += demand;
        if (this.producerFn) {
          this.producerFn(outstandingDemand, {
            emit: (item) => {
              if (outstandingDemand > 0 && !isTerminated) {
                outstandingDemand--;
                subscriber.onNext(item);
              }
            },
            complete: () => {
              if (!isTerminated) {
                isTerminated = true;
                if (subscriber.onComplete) subscriber.onComplete();
              }
            },
            error: (err) => {
              if (!isTerminated) {
                isTerminated = true;
                if (subscriber.onError) subscriber.onError(err);
              }
            }
          });
        }
      },
      () => {
        isTerminated = true;
      }
    );

    if (subscriber.onSubscribe) {
      subscriber.onSubscribe(subscription);
    }
  }

  static fromArray(items) {
    return new Publisher((demand, emitter) => {
      let index = 0;
      while (demand > 0 && index < items.length) {
        emitter.emit(items[index]);
        index++;
      }
      if (index >= items.length) {
        emitter.complete();
      }
    });
  }

  map(transformFn) {
    return new Publisher((demand, emitter) => {
      this.subscribe({
        onSubscribe: (sub) => sub.request(demand),
        onNext: (item) => {
          try {
            emitter.emit(transformFn(item));
          } catch (err) {
            emitter.error(err);
          }
        },
        onError: (err) => emitter.error(err),
        onComplete: () => emitter.complete()
      });
    });
  }

  filter(predicateFn) {
    return new Publisher((demand, emitter) => {
      this.subscribe({
        onSubscribe: (sub) => sub.request(demand),
        onNext: (item) => {
          try {
            if (predicateFn(item)) emitter.emit(item);
          } catch (err) {
            emitter.error(err);
          }
        },
        onError: (err) => emitter.error(err),
        onComplete: () => emitter.complete()
      });
    });
  }
}

class Subscriber {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.subscription = null;
  }

  onSubscribe(subscription) {
    this.subscription = subscription;
    if (this.handlers.onSubscribe) {
      this.handlers.onSubscribe(subscription);
    } else {
      subscription.request(1); // Default pull 1
    }
  }

  onNext(item) {
    if (this.handlers.onNext) {
      this.handlers.onNext(item, this.subscription);
    }
  }

  onError(err) {
    if (this.handlers.onError) {
      this.handlers.onError(err);
    }
  }

  onComplete() {
    if (this.handlers.onComplete) {
      this.handlers.onComplete();
    }
  }
}

module.exports = {
  Subscription,
  Publisher,
  Subscriber
};
